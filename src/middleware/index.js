const jwt = require('jsonwebtoken');
const { ZodError } = require('zod');
const config = require('../config');
const { HttpError, unauthorized } = require('../utils/errors');

/** Require a valid "Authorization: Bearer <access token>" header. */
function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const [scheme, token] = header.split(' ');
  if (scheme !== 'Bearer' || !token) return next(unauthorized('Missing access token'));
  try {
    const payload = jwt.verify(token, config.jwt.accessSecret);
    req.user = { id: Number(payload.sub), email: payload.email, demo: Boolean(payload.demo) };
    return next();
  } catch {
    return next(unauthorized('Invalid or expired access token'));
  }
}

/** Turns off a feature for "Try the demo" accounts (e.g. public sharing, so the demo can't be used for spam). */
const notInDemo = (what) => (req, res, next) => (
  req.user?.demo ? res.status(403).json({ error: `${what} is turned off in the demo. Make your own free account to use it.`, code: 'DEMO' }) : next()
);

/** Like requireAuth, but carries on as a guest when there is no (valid) token. */
function optionalAuth(req, res, next) {
  const [scheme, token] = (req.headers.authorization || '').split(' ');
  if (scheme === 'Bearer' && token) {
    try {
      const payload = jwt.verify(token, config.jwt.accessSecret);
      req.user = { id: Number(payload.sub), email: payload.email };
    } catch { /* treat as a guest */ }
  }
  next();
}

/** Validate req.body / req.query / req.params against Zod schemas. */
const validate = (schemas) => (req, res, next) => {
  try {
    for (const key of ['body', 'query', 'params']) {
      if (schemas[key]) req[key === 'query' ? 'validatedQuery' : key] = schemas[key].parse(req[key]);
    }
    next();
  } catch (err) {
    next(err);
  }
};

function notFoundHandler(req, res) {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      error: 'Validation failed',
      details: err.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    });
  }
  if (err instanceof HttpError) {
    return res.status(err.status).json({
      error: err.message,
      ...(err.details && { details: err.details }),
      ...(typeof err.code === 'string' && { code: err.code }),
      ...(err.retryAfter && { retryAfter: err.retryAfter }),
    });
  }
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON body' });
  if (err.code === '23505') return res.status(409).json({ error: 'Resource already exists' });

  console.error(err);
  return res.status(500).json({ error: 'Internal server error' });
}

module.exports = { requireAuth, optionalAuth, notInDemo, validate, notFoundHandler, errorHandler };
