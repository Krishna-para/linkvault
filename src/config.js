require('dotenv').config({ quiet: true });

const env = process.env.NODE_ENV || 'development';
const isTest = env === 'test';
const isProd = env === 'production';

function jwtSecret() {
  const value = process.env.JWT_ACCESS_SECRET;
  if (value && value !== 'replace-me') return value;
  if (isProd) throw new Error('JWT_ACCESS_SECRET must be set in production');
  if (!isTest) console.warn('⚠️  JWT_ACCESS_SECRET is not set — using an insecure development secret');
  return 'dev-insecure-secret-change-me';
}

const list = (value) => (value || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);

module.exports = {
  env,
  isTest,
  isProd,
  port: Number(process.env.PORT || 4000),
  appName: process.env.APP_NAME || 'LinkVault',
  // Public URL of the site (used in emails). In dev the React app runs on 5173.
  appUrl: process.env.APP_URL || 'http://localhost:5173',
  databaseUrl: process.env.DATABASE_URL || 'postgres://postgres:postgres@localhost:5432/linkvault',
  jwt: {
    accessSecret: jwtSecret(),
    accessTtl: process.env.JWT_ACCESS_TTL || '15m',
    refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS || 30),
  },
  otp: {
    ttlMinutes: Number(process.env.OTP_TTL_MINUTES || 10),
    maxAttempts: Number(process.env.OTP_MAX_ATTEMPTS || 5),
    resendCooldownSec: Number(process.env.OTP_RESEND_COOLDOWN_SEC || 60),
    maxPerHour: Number(process.env.OTP_MAX_PER_HOUR || 6),
  },
  // Email: Brevo's API if BREVO_API_KEY is set (works on Render's free plan), otherwise SMTP.
  // With neither, emails are printed in the server console instead of sent.
  email: {
    brevoKey: process.env.BREVO_API_KEY || '',
  },
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    pass: process.env.SMTP_PASS || '',
    from: process.env.MAIL_FROM || 'LinkVault <no-reply@linkvault.local>',
  },
  // "Try the demo": a temporary account per visitor, filled from DEMO_TEMPLATE_EMAIL's links (or a built-in set)
  demo: {
    enabled: process.env.DEMO_ENABLED !== 'false',
    templateEmail: (process.env.DEMO_TEMPLATE_EMAIL || '').trim().toLowerCase(),
    ttlHours: Number(process.env.DEMO_TTL_HOURS || 24),
    aiPerHour: Number(process.env.DEMO_AI_PER_HOUR || 10),
  },
  // "Continue with Google" (uses the Firebase settings below). Set GOOGLE_SIGN_IN=false to hide it.
  googleSignIn: process.env.GOOGLE_SIGN_IN !== 'false',
  // Phone OTP provider:
  //   console  → OTP is printed in the server console (development, no cost)
  //   twilio   → our server generates the OTP and Twilio sends the SMS
  //   firebase → Firebase sends + checks the SMS in the browser; our server verifies Firebase's ID token
  phoneAuthProvider: process.env.PHONE_AUTH_PROVIDER || 'console',
  sms: {
    twilioSid: process.env.TWILIO_ACCOUNT_SID || '',
    twilioToken: process.env.TWILIO_AUTH_TOKEN || '',
    twilioFrom: process.env.TWILIO_FROM || '',
  },
  // Firebase web config (public values from Firebase console → Project settings → Your apps)
  firebase: {
    apiKey: process.env.FIREBASE_API_KEY || '',
    authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
    projectId: process.env.FIREBASE_PROJECT_ID || '',
    appId: process.env.FIREBASE_APP_ID || '',
  },
  defaultPhoneCountry: process.env.DEFAULT_PHONE_COUNTRY || 'IN',
  // Emails/phones listed here become admins automatically when they log in.
  adminEmails: list(process.env.ADMIN_EMAILS),
  adminPhones: list(process.env.ADMIN_PHONES),
  maxLinksPerUser: Number(process.env.MAX_LINKS_PER_USER || 5000),

  // AI (Google Gemini). Leave GEMINI_API_KEY empty to switch the AI features off.
  ai: {
    geminiKey: process.env.GEMINI_API_KEY || '',
    model: process.env.GEMINI_MODEL || 'gemini-flash-latest',
    // used when the main model is busy; set it empty to turn the fallback off
    fallbackModel: process.env.GEMINI_FALLBACK_MODEL ?? 'gemini-flash-lite-latest',
    requestsPerHour: Number(process.env.AI_REQUESTS_PER_HOUR || 60),
  },
  corsOrigin: process.env.CORS_ORIGIN || '*',
  linkCheckCron: process.env.LINK_CHECK_CRON || '0 3 * * *', // every day at 03:00
  // Allow fetching private/loopback addresses (only for local testing — never in production)
  allowPrivateFetch: process.env.ALLOW_PRIVATE_FETCH === 'true',
};
