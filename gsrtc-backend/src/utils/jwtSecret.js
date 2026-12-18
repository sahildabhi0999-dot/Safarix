const MIN_JWT_SECRET_BYTES = 32;
const WEAK_SECRET_PREFIX = /^(?:change(?:me|[-_ ]?this)?|replace(?:me|[-_ ]?this)?|your(?:[-_ ]|$)|default(?:[-_ ]|$)|password(?:[-_ ]|$)|secret(?:[-_ ]|$))/i;

export const isSecureJwtSecret = (value) => {
  if (typeof value !== 'string' || value !== value.trim()) return false;
  if (Buffer.byteLength(value, 'utf8') < MIN_JWT_SECRET_BYTES) return false;
  if (WEAK_SECRET_PREFIX.test(value)) return false;
  if (/^(.)\1{15,}$/s.test(value)) return false;
  return true;
};

export const getJwtSecret = (value = process.env.JWT_SECRET) => {
  if (!isSecureJwtSecret(value)) {
    throw new Error('JWT_SECRET is missing or insecure; configure a strong secret before authentication.');
  }
  return value;
};

// Validate authentication configuration before the backend opens its database
// connection. Otherwise successful registration/login can fail only after
// account or last-login writes have already happened.
export const assertJwtSecretConfigured = (env = process.env) => {
  getJwtSecret(env.JWT_SECRET);
  return true;
};

