const fs = require('fs');
const path = require('path');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const { rateLimit } = require('express-rate-limit');
const config = require('./config');
const db = require('./db');
const { requireAuth, notFoundHandler, errorHandler } = require('./middleware');
const { asyncHandler } = require('./utils/errors');
const { checkLinks } = require('./jobs/linkChecker');

const app = express();

app.set('trust proxy', 1);
app.use(helmet({
  // "Continue with Google" opens Google's sign-in in a popup that has to report back to this page
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'img-src': ["'self'", 'data:', 'https:', 'http:'], // favicons & preview images come from other sites
      // Firebase phone sign-in: Google's reCAPTCHA check, and Firebase's sign-in servers
      'script-src': ["'self'", 'https://www.google.com/recaptcha/', 'https://www.gstatic.com/recaptcha/', 'https://apis.google.com'],
      'frame-src': ["'self'", 'https://www.google.com/recaptcha/', 'https://recaptcha.google.com/recaptcha/', 'https://*.firebaseapp.com'],
      'connect-src': [
        "'self'",
        'https://identitytoolkit.googleapis.com',
        'https://securetoken.googleapis.com',
        'https://www.google.com/recaptcha/',
        'https://recaptchaenterprise.googleapis.com',
      ],
    },
  },
}));
app.use(cors({ origin: config.corsOrigin === '*' ? true : config.corsOrigin.split(',') }));
app.use(express.json({ limit: '100kb' }));
app.use('/api', rateLimit({ windowMs: 60 * 1000, limit: config.isTest ? 10000 : 300, standardHeaders: 'draft-7', legacyHeaders: false }));

// Cheap "are you awake?" check: no database, so pinging it every few minutes
// keeps the Render server awake without keeping the Neon database awake too
app.get('/api/ping', (req, res) => res.json({ ok: true }));

// Full health check (also checks the database)
app.get('/api/health', asyncHandler(async (req, res) => {
  await db.query('SELECT 1');
  res.json({ status: 'ok', uptime: Math.round(process.uptime()) });
}));

// Public routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/public', require('./routes/public').router);
app.use('/api/collections', requireAuth, require('./routes/collections'));

// Protected routes
app.use('/api/links', requireAuth, require('./routes/links'));
app.use('/api/folders', requireAuth, require('./routes/folders'));
app.use('/api/tags', requireAuth, require('./routes/tags'));
app.use('/api/transfer', requireAuth, require('./routes/transfer'));
app.use('/api/ai', requireAuth, require('./routes/ai'));
app.use('/api/admin', requireAuth, require('./routes/admin'));

// Manually trigger a dead-link check for the current user's links
app.post('/api/link-check', requireAuth, asyncHandler(async (req, res) => {
  res.json(await checkLinks({ userId: req.user.id, olderThanHours: 0 }));
}));

app.use('/api', notFoundHandler);

// React frontend (built with `npm run build` into client/dist).
// Any non-API route returns index.html so React Router can handle it (/, /login, /c/:slug…).
const clientDir = path.join(__dirname, '..', 'client', 'dist');
if (fs.existsSync(clientDir)) {
  app.use(express.static(clientDir, {
    index: false,
    setHeaders(res, filePath) {
      if (filePath.includes(`${path.sep}assets${path.sep}`)) {
        // Vite puts a content hash in these file names, so they can be cached forever
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else {
        // sw.js, manifest, icons: always check for a new version so app updates reach phones
        res.setHeader('Cache-Control', 'no-cache');
      }
    },
  }));
  app.get(/^(?!\/api).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache');
    res.sendFile(path.join(clientDir, 'index.html'));
  });
}

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
