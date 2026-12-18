export const DEFAULT_LOGIN_RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;
export const DEFAULT_LOGIN_RATE_LIMIT_MAX = 10;
const MAX_TRACKED_IPS = 10_000;

const readPositiveInteger = (value, fallback, maximum) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed > 0 && parsed <= maximum
    ? parsed
    : fallback;
};

export const resolveLoginRateLimitConfig = (env = process.env) => ({
  windowMs: readPositiveInteger(
    env.AUTH_LOGIN_RATE_LIMIT_WINDOW_MS,
    DEFAULT_LOGIN_RATE_LIMIT_WINDOW_MS,
    24 * 60 * 60 * 1000,
  ),
  maxRequests: readPositiveInteger(
    env.AUTH_LOGIN_RATE_LIMIT_MAX,
    DEFAULT_LOGIN_RATE_LIMIT_MAX,
    1000,
  ),
});

export const createLoginRateLimiter = ({
  getConfig = () => resolveLoginRateLimitConfig(process.env),
  now = () => Date.now(),
  maxTrackedIps = MAX_TRACKED_IPS,
} = {}) => {
  const attempts = new Map();

  const limiter = (req, res, next) => {
    const currentTime = now();
    const { windowMs, maxRequests } = getConfig();
    const key = req.ip || req.socket?.remoteAddress || 'unknown';
    let bucket = attempts.get(key);

    if (!bucket || bucket.resetAt <= currentTime) {
      if (attempts.size >= maxTrackedIps) {
        for (const [candidate, candidateBucket] of attempts) {
          if (candidateBucket.resetAt <= currentTime) attempts.delete(candidate);
          if (attempts.size < maxTrackedIps) break;
        }
        if (attempts.size >= maxTrackedIps) {
          attempts.delete(attempts.keys().next().value);
        }
      }
      bucket = { count: 0, resetAt: currentTime + windowMs };
      attempts.set(key, bucket);
    }

    if (bucket.count >= maxRequests) {
      const retryAfterSeconds = Math.max(1, Math.ceil((bucket.resetAt - currentTime) / 1000));
      res.set('Retry-After', String(retryAfterSeconds));
      return res.status(429).json({
        success: false,
        code: 'LOGIN_RATE_LIMITED',
        message: 'Too many login attempts. Please try again later.',
      });
    }

    bucket.count += 1;
    return next();
  };

  limiter.reset = () => attempts.clear();
  return limiter;
};

// Configuration is read on each request, after server startup has loaded dotenv.
export const loginRateLimit = createLoginRateLimiter();
