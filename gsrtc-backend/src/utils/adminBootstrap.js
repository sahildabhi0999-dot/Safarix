import { Buffer } from 'node:buffer';

const EXPECTED_DATABASE = 'gsrtc_tracker';
const LOOPBACK_HOSTS = new Set(['127.0.0.1', '::1', 'localhost']);

export class AdminBootstrapError extends Error {
  constructor(message) {
    super(message);
    this.name = 'AdminBootstrapError';
  }
}

export const validateLocalMongoUri = (uri) => {
  if (typeof uri !== 'string' || !uri.trim() || /^mongodb\+srv:/i.test(uri)) {
    throw new AdminBootstrapError('Only a mongodb:// URI with one literal loopback host is allowed.');
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new AdminBootstrapError('MongoDB URI is malformed or has an unsupported host list.');
  }

  if (parsed.protocol !== 'mongodb:' || parsed.hash) {
    throw new AdminBootstrapError('Only a mongodb:// URI with one literal loopback host is allowed.');
  }

  const authorityMatch = uri.match(/^mongodb:\/\/([^/?#]+)/i);
  const authority = authorityMatch?.[1] || '';
  const hostPort = authority.slice(authority.lastIndexOf('@') + 1);
  if (!hostPort || hostPort.includes(',')) {
    throw new AdminBootstrapError('MongoDB URI must identify exactly one loopback host.');
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!LOOPBACK_HOSTS.has(hostname)) {
    throw new AdminBootstrapError('Remote MongoDB hosts are not allowed for first-Admin provisioning.');
  }

  let databaseName;
  try {
    databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  } catch {
    throw new AdminBootstrapError('MongoDB URI must name the local gsrtc_tracker database.');
  }
  assertExpectedDatabaseName(databaseName);

  if (parsed.searchParams.has('replicaSet') || parsed.searchParams.get('directConnection') === 'false' || parsed.searchParams.get('loadBalanced') === 'true') {
    throw new AdminBootstrapError('Replica-set discovery and load-balanced MongoDB targets are not allowed.');
  }

  return { databaseName, hostname, port: parsed.port ? Number(parsed.port) : 27017 };
};

export const assertExpectedDatabaseName = (databaseName) => {
  if (databaseName !== EXPECTED_DATABASE) {
    throw new AdminBootstrapError('Connected database must be exactly gsrtc_tracker.');
  }
};

export const assertLoopbackConnection = (connection) => {
  const host = String(connection?.host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!LOOPBACK_HOSTS.has(host)) {
    throw new AdminBootstrapError('Connected MongoDB host is not loopback; provisioning was refused.');
  }
  assertExpectedDatabaseName(connection?.name);
};

export const assertNoExistingAdmin = (adminCount) => {
  if (Number(adminCount) !== 0) {
    throw new AdminBootstrapError('An Admin account already exists; first-Admin provisioning is disabled.');
  }
};

export const assertIdentityAvailable = (existingUser) => {
  if (existingUser) {
    throw new AdminBootstrapError('That email or mobile is already used by an account; no account was changed.');
  }
};

export const normalizeAdminEmail = (value) => String(value ?? '').trim().toLowerCase();

export const validateAdminEmail = (email) => (
  typeof email === 'string'
  && email.length <= 254
  && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
);

export const normalizeAdminMobile = (value) => {
  let digits = String(value ?? '').replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
  return digits;
};

export const validateAdminMobile = (mobile) => /^[6-9]\d{9}$/.test(mobile);

export const validateAdminName = (name) => typeof name === 'string' && name.trim().length >= 2 && name.trim().length <= 100;

export const validateAdminPassword = (password) => (
  typeof password === 'string'
  && Buffer.byteLength(password, 'utf8') >= 14
  && Buffer.byteLength(password, 'utf8') <= 72
  && /^[\x21-\x7E]+$/.test(password)
  && /[a-z]/.test(password)
  && /[A-Z]/.test(password)
  && /\d/.test(password)
  && /[^A-Za-z0-9]/.test(password)
);

// Reads printable ASCII in raw terminal mode. No password characters or mask are echoed.
export const readHiddenLine = ({ input = process.stdin, output = process.stdout, prompt = 'Password: ' } = {}) => new Promise((resolve, reject) => {
  if (!input?.isTTY || typeof input.setRawMode !== 'function') {
    reject(new AdminBootstrapError('A real interactive terminal is required for hidden password input.'));
    return;
  }

  let value = '';
  let settled = false;
  const finish = (error) => {
    if (settled) return;
    settled = true;
    input.off('data', onData);
    try { input.setRawMode(false); } catch { /* Restore is best-effort after terminal failure. */ }
    input.pause();
    output.write('\n');
    if (error) reject(error);
    else resolve(value);
  };
  const onData = (chunk) => {
    for (const character of String(chunk)) {
      if (character === '\u0003') return finish(new AdminBootstrapError('Password entry canceled.'));
      if (character === '\r' || character === '\n') return finish();
      if (character === '\u007f' || character === '\b') {
        value = value.slice(0, -1);
        continue;
      }
      if (character >= '\x21' && character <= '\x7e') value += character;
    }
  };

  try {
    input.setEncoding?.('utf8');
    input.setRawMode(true);
    output.write(prompt);
    input.on('data', onData);
    input.resume();
  } catch {
    finish(new AdminBootstrapError('Unable to enable hidden password input in this terminal.'));
  }
});

