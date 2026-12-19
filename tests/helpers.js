const request = require('supertest');
const { outbox } = require('../src/services/notify');

/** The last code sent to this email or phone (tests read the outbox instead of an inbox). */
function lastCode(to) {
  const msg = [...outbox].reverse().find((m) => m.to === to);
  return msg && msg.text.match(/\b(\d{6})\b/)[1];
}

/** Sign up with email + password and confirm the email code: returns { user, accessToken, refreshToken }. */
async function signUp(app, { name = 'Asha', email = 'asha@example.com', password = 'supersecret1' } = {}) {
  await request(app).post('/api/auth/register').send({ name, email, password });
  const res = await request(app).post('/api/auth/verify-email').send({ email, code: lastCode(email) });
  return res.body;
}

module.exports = { signUp, lastCode, outbox };
