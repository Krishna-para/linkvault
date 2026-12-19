/**
 * Sending emails and SMS.
 *
 * Development: if SMTP / SMS are not configured, messages are printed in the server
 * console so you can copy the OTP from your terminal.
 * Tests: messages are collected in `outbox` so tests can read the codes.
 */
const nodemailer = require('nodemailer');
const config = require('../config');

const outbox = []; // used by tests

let transporter = null;
function getTransporter() {
  if (!config.smtp.host) return null;
  transporter ??= nodemailer.createTransport({
    host: config.smtp.host,
    port: config.smtp.port,
    secure: config.smtp.port === 465,
    auth: config.smtp.user ? { user: config.smtp.user, pass: config.smtp.pass } : undefined,
  });
  return transporter;
}

function printToConsole(kind, to, subject, text) {
  const line = '─'.repeat(60);
  console.log(`\n${line}\n📨 ${kind} to ${to}${subject ? `\n   Subject: ${subject}` : ''}\n\n${text}\n${line}\n`);
}

async function sendEmail({ to, subject, text, html }) {
  if (config.isTest) {
    outbox.push({ type: 'email', to, subject, text });
    return;
  }
  const t = getTransporter();
  if (!t) {
    printToConsole('EMAIL (dev mode — set SMTP_HOST to send for real)', to, subject, text);
    return;
  }
  await t.sendMail({ from: config.smtp.from, to, subject, text, html });
}

async function sendSms({ to, body }) {
  if (config.isTest) {
    outbox.push({ type: 'sms', to, text: body });
    return;
  }
  if (config.phoneAuthProvider === 'twilio') {
    const { twilioSid, twilioToken, twilioFrom } = config.sms;
    const res = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, {
      method: 'POST',
      headers: {
        Authorization: `Basic ${Buffer.from(`${twilioSid}:${twilioToken}`).toString('base64')}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: new URLSearchParams({ To: to, From: twilioFrom, Body: body }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      throw new Error(`SMS failed: ${data.message || res.status}`);
    }
    return;
  }
  printToConsole('SMS (dev mode — PHONE_AUTH_PROVIDER=console)', to, null, body);
}

/** Branded HTML email with a big code. */
function otpEmail({ title, intro, code, footer }) {
  const minutes = config.otp.ttlMinutes;
  const text = `${intro}\n\nYour code: ${code}\n\nIt expires in ${minutes} minutes.\n${footer || ''}`;
  const html = `
  <div style="font-family:Inter,Segoe UI,Arial,sans-serif;background:#f4f5fb;padding:32px">
    <div style="max-width:460px;margin:auto;background:#fff;border-radius:16px;padding:32px;border:1px solid #e5e7eb">
      <div style="font-weight:800;font-size:20px;color:#111827">⛓ ${config.appName}</div>
      <h1 style="font-size:20px;color:#111827;margin:24px 0 8px">${title}</h1>
      <p style="color:#4b5563;line-height:1.5;margin:0 0 20px">${intro}</p>
      <div style="font-size:34px;letter-spacing:10px;font-weight:800;text-align:center;background:#eef2ff;color:#4338ca;border-radius:12px;padding:16px">${code}</div>
      <p style="color:#6b7280;font-size:13px;margin:20px 0 0">This code expires in ${minutes} minutes. ${footer || ''}</p>
    </div>
  </div>`;
  return { text, html };
}

module.exports = { sendEmail, sendSms, otpEmail, outbox };
