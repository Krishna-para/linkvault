const crypto = require('crypto');
const db = require('../db');
const config = require('../config');
const { HttpError } = require('../utils/errors');

/**
 * Six-digit one-time codes for: verify_email, reset_password, email_login, phone_login.
 * Codes are stored as an HMAC (never in plain text), expire after OTP_TTL_MINUTES,
 * allow OTP_MAX_ATTEMPTS wrong tries, and can't be re-sent faster than the cooldown.
 */
const PURPOSES = ['verify_email', 'reset_password', 'email_login', 'phone_login'];

const hashCode = (destination, purpose, code) => crypto
  .createHmac('sha256', config.jwt.accessSecret)
  .update(`${purpose}:${destination}:${code}`)
  .digest('hex');

class OtpError extends HttpError {
  constructor(status, message, extra = {}) {
    super(status, message);
    Object.assign(this, extra);
  }
}

/** Make a new code (the previous unused one stops working). Returns the code so the caller can send it. */
async function createOtp(destination, purpose) {
  if (!PURPOSES.includes(purpose)) throw new Error(`Unknown OTP purpose ${purpose}`);
  const { rows: [recent] } = await db.query(
    `SELECT COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS last_hour,
            EXTRACT(EPOCH FROM (NOW() - MAX(created_at)))::int AS since_last
     FROM otp_codes WHERE destination = $1 AND purpose = $2`,
    [destination, purpose],
  );
  if (recent.since_last !== null && recent.since_last < config.otp.resendCooldownSec) {
    const wait = config.otp.resendCooldownSec - recent.since_last;
    throw new OtpError(429, `Please wait ${wait} seconds before asking for another code.`, { retryAfter: wait });
  }
  if (recent.last_hour >= config.otp.maxPerHour) {
    throw new OtpError(429, 'Too many codes asked for. Try again in an hour.');
  }

  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await db.withTransaction(async (client) => {
    await client.query(
      'UPDATE otp_codes SET consumed_at = NOW() WHERE destination = $1 AND purpose = $2 AND consumed_at IS NULL',
      [destination, purpose],
    );
    await client.query(
      `INSERT INTO otp_codes (destination, purpose, code_hash, expires_at)
       VALUES ($1, $2, $3, NOW() + make_interval(mins => $4))`,
      [destination, purpose, hashCode(destination, purpose, code), config.otp.ttlMinutes],
    );
  });
  return code;
}

/** Check a code. Throws a friendly 400 when it's wrong, expired or tried too often. */
async function verifyOtp(destination, purpose, code) {
  const { rows: [otp] } = await db.query(
    `SELECT * FROM otp_codes WHERE destination = $1 AND purpose = $2 AND consumed_at IS NULL
     ORDER BY created_at DESC LIMIT 1`,
    [destination, purpose],
  );
  if (!otp) throw new OtpError(400, 'This code is no longer valid. Ask for a new one.', { code: 'OTP_INVALID' });
  if (new Date(otp.expires_at) < new Date()) throw new OtpError(400, 'This code has expired. Ask for a new one.', { code: 'OTP_EXPIRED' });
  if (otp.attempts >= config.otp.maxAttempts) {
    throw new OtpError(400, 'Too many wrong tries. Ask for a new code.', { code: 'OTP_LOCKED' });
  }

  const expected = Buffer.from(otp.code_hash, 'hex');
  const given = Buffer.from(hashCode(destination, purpose, String(code).trim()), 'hex');
  if (!crypto.timingSafeEqual(expected, given)) {
    const { rows: [{ attempts }] } = await db.query(
      'UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1 RETURNING attempts', [otp.id],
    );
    const left = config.otp.maxAttempts - attempts;
    throw new OtpError(400, left > 0 ? `That code isn't right. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Too many wrong tries. Ask for a new code.', { code: 'OTP_WRONG' });
  }
  await db.query('UPDATE otp_codes SET consumed_at = NOW() WHERE id = $1', [otp.id]);
}

module.exports = { createOtp, verifyOtp, OtpError };
