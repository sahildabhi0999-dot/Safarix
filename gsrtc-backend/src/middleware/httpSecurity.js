import { randomUUID } from 'node:crypto';

const DEVELOPMENT_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5174',
  'http://127.0.0.1:5174',
];

const normalizeOrigin = (value) => {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    if (parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return null;
    return parsed.origin;
  } catch {
    return null;
  }
};

export const resolveCorsOrigins = (env = process.env) => {
  const configured = String(env.CORS_ALLOWED_ORIGINS || '')
    .split(',')
    .map(normalizeOrigin)
    .filter(Boolean);
  if (env.NODE_ENV === 'production') return [...new Set(configured)];
  return [...new Set([...DEVELOPMENT_ORIGINS, ...configured])];
};

export const createCorsOptions = (env = process.env) => {
  const allowedOrigins = new Set(resolveCorsOrigins(env));
  return {
    credentials: false,
    origin(origin, callback) {
      if (!origin) return callback(null, true);
      return callback(null, allowedOrigins.has(origin));
    },
    exposedHeaders: ['X-Request-ID'],
  };
};

const SAFE_ERROR_NAMES = new Set([
  'Error', 'TypeError', 'RangeError', 'SyntaxError', 'ValidationError', 'CastError',
  'MongoServerError', 'MongoNetworkError', 'MongoTimeoutError', 'MongoConnectionError',
]);

const SENSITIVE_KEY = /password|passwd|hash|token|secret|authorization|cookie|email|mobile|phone|name|employee|identifier|username|address|dob|birth|user.?id/i;
const MAX_DIAGNOSTIC_LENGTH = 12000;

const collectSensitiveValues = (value, key = '', found = new Set(), depth = 0) => {
  if (depth > 6 || value == null) return found;
  if (SENSITIVE_KEY.test(key)) {
    if (typeof value === 'string' || typeof value === 'number') {
      const rendered = String(value);
      if (rendered.length >= 3) found.add(rendered);
    }
    return found;
  }
  if (Array.isArray(value)) {
    for (const item of value) collectSensitiveValues(item, key, found, depth + 1);
  } else if (typeof value === 'object') {
    for (const [childKey, child] of Object.entries(value)) {
      collectSensitiveValues(child, childKey, found, depth + 1);
    }
  }
  return found;
};

const redactDiagnosticText = (value, req) => {
  let text = String(value ?? '').slice(0, MAX_DIAGNOSTIC_LENGTH);
  const privateValues = new Set();
  for (const source of [req?.body, req?.params, req?.query, req?.user, req?.headers]) {
    collectSensitiveValues(source, '', privateValues);
  }
  for (const privateValue of [...privateValues].sort((a, b) => b.length - a.length)) {
    text = text.split(privateValue).join('[REDACTED]');
  }
  return text
    .replace(/\b(Bearer\s+)[A-Za-z0-9._~+\/-]+=*/gi, '$1[REDACTED]')
    .replace(/\beyJ[A-Za-z0-9_-]*\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g, '[REDACTED_JWT]')
    .replace(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi, '[REDACTED_EMAIL]')
    .replace(/\b(?:\+?\d[\d ()-]{7,}\d)\b/g, '[REDACTED_PHONE]')
    .replace(/\b(password|passwd|hash|token|secret|authorization|cookie|email|mobile|phone|fullName|firstName|lastName|employeeId|identifier|username|address|dob|userId)\s*([:=])\s*([^\s,;\]}]+)/gi, '$1$2[REDACTED]')
    .slice(0, MAX_DIAGNOSTIC_LENGTH);
};

export const ensureRequestId = (req, res) => {
  if (!req.requestId) req.requestId = randomUUID();
  if (!res.headersSent) res.setHeader('X-Request-ID', req.requestId);
  return req.requestId;
};

export const requestIdMiddleware = (req, res, next) => {
  ensureRequestId(req, res);
  next();
};

export const logInternalError = (req, error, context = 'api', logger = console) => {
  const requestId = req?.requestId || 'unavailable';
  const safeContext = /^[a-z0-9._-]{1,60}$/i.test(context) ? context : 'api';
  const errorName = SAFE_ERROR_NAMES.has(error?.name) ? error.name : 'Error';
  const errorMessage = redactDiagnosticText(error?.message || 'Unhandled internal error', req);
  const errorStack = redactDiagnosticText(error?.stack || '', req);
  try {
    logger.error('[Internal API Error]', JSON.stringify({
      requestId,
      context: safeContext,
      errorName,
      errorMessage,
      errorStack,
    }));
  } catch {
    // Logging must not turn a handled application error into another failure.
  }
};

export const sendInternalServerError = (req, res, error, context = 'api', logger = console) => {
  const requestId = ensureRequestId(req, res);
  logInternalError(req, error, context, logger);
  if (res.headersSent) return res.end?.();
  return res.status(500).json({
    success: false,
    code: 'INTERNAL_SERVER_ERROR',
    message: 'An unexpected error occurred.',
    requestId,
  });
};

export const safeErrorHandler = (err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.status === 400 && err?.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Request body is not valid JSON.', requestId: ensureRequestId(req, res) });
  }
  if (err?.status === 413 && err?.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Request body is too large.', requestId: ensureRequestId(req, res) });
  }
  return sendInternalServerError(req, res, err, 'express.error-handler');
};

export const securityHeadersMiddleware = (req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('X-DNS-Prefetch-Control', 'off');
  res.setHeader('X-Download-Options', 'noopen');
  res.setHeader('X-Permitted-Cross-Domain-Policies', 'none');
  res.setHeader('X-XSS-Protection', '0');
  next();
};
