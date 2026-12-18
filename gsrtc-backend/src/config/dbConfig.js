export const DEFAULT_DATABASE_NAME = 'gsrtc_tracker';
export const DEFAULT_LOCAL_MONGODB_URI = 'mongodb://127.0.0.1:27017/gsrtc_tracker';
const SCRATCH_DATABASE_PATTERN = /^gsrtc_scratch_[a-f0-9]{32}$/;

export class MongoConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MongoConfigurationError';
  }
}

const parseLocalFlag = (value) => {
  if (value === undefined || value === '') return undefined;
  if (/^true$/i.test(value)) return true;
  if (/^false$/i.test(value)) return false;
  throw new MongoConfigurationError('USE_LOCAL_DB must be either true or false.');
};

const validateLocalUri = (uri) => {
  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new MongoConfigurationError(
      'LOCAL_MONGODB_URI must target 127.0.0.1:27017/gsrtc_tracker.'
    );
  }

  const databaseName = decodeURIComponent(parsed.pathname.replace(/^\//, ''));
  const authority = uri.slice('mongodb://'.length).split(/[/?#]/, 1)[0];
  if (
    parsed.protocol !== 'mongodb:' ||
    parsed.hostname !== '127.0.0.1' ||
    parsed.port !== '27017' ||
    authority.includes(',') ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    databaseName !== DEFAULT_DATABASE_NAME ||
    parsed.hash
  ) {
    throw new MongoConfigurationError(
      'LOCAL_MONGODB_URI must target only 127.0.0.1:27017/gsrtc_tracker.'
    );
  }
};

export const resolveMongoConfig = (env = process.env) => {
  const featureFlags = ['DEMO_REVIEW_MODE', 'DEMO_PAYMENTS_ENABLED', 'LOCAL_DEMO_BOOKINGS_ENABLED'];
  const enabledFeatures = new Set();
  for (const name of featureFlags) {
    const value = env[name];
    if (value === undefined || value === '') continue;
    if (value !== 'true' && value !== 'false') {
      throw new MongoConfigurationError(`${name} must be exactly true or false.`);
    }
    if (value === 'true') enabledFeatures.add(name);
  }
  const mainLocalOptIn = env.ALLOW_MAIN_LOCAL_DB;
  if (mainLocalOptIn !== undefined && mainLocalOptIn !== '' && mainLocalOptIn !== 'true' && mainLocalOptIn !== 'false') {
    throw new MongoConfigurationError('ALLOW_MAIN_LOCAL_DB must be exactly true or false.');
  }
  const mainDemoPaymentOptIn = env.ALLOW_MAIN_LOCAL_DEMO_PAYMENTS;
  if (mainDemoPaymentOptIn !== undefined && mainDemoPaymentOptIn !== '' && mainDemoPaymentOptIn !== 'true' && mainDemoPaymentOptIn !== 'false') {
    throw new MongoConfigurationError('ALLOW_MAIN_LOCAL_DEMO_PAYMENTS must be exactly true or false.');
  }
  const demoPaymentOnly = enabledFeatures.size === 1 && enabledFeatures.has('DEMO_PAYMENTS_ENABLED');
  const approvedMainDemo = demoPaymentOnly && mainLocalOptIn === 'true' && mainDemoPaymentOptIn === 'true';
  if (enabledFeatures.size && mainLocalOptIn === 'true' && !approvedMainDemo) {
    throw new MongoConfigurationError('ALLOW_MAIN_LOCAL_DB cannot be combined with demo or review modes without the dedicated demo-payment opt-in.');
  }
  if (enabledFeatures.size && !env.LOCAL_SCRATCH_DATABASE && !approvedMainDemo) {
    throw new MongoConfigurationError('Demo and review modes require an explicitly selected local scratch database.');
  }

  const localFlag = parseLocalFlag(env.USE_LOCAL_DB);
  const target = (env.MONGODB_TARGET || '').trim().toLowerCase();
  if (!target && localFlag === undefined) {
    throw new MongoConfigurationError('An explicit USE_LOCAL_DB or MONGODB_TARGET selection is required; implicit database defaults are disabled.');
  }
  if (target && target !== 'local' && target !== 'atlas') {
    throw new MongoConfigurationError('MONGODB_TARGET must be local or atlas.');
  }
  if ((target === 'local' && localFlag === false) || (target === 'atlas' && localFlag === true)) {
    throw new MongoConfigurationError('USE_LOCAL_DB conflicts with MONGODB_TARGET.');
  }

  const allowScratch = parseLocalFlag(env.ALLOW_LOCAL_SCRATCH_DB);
  const scratchDatabase = (env.LOCAL_SCRATCH_DATABASE || '').trim();
  if (allowScratch === true || scratchDatabase) {
    if (mainDemoPaymentOptIn === 'true') {
      throw new MongoConfigurationError('ALLOW_MAIN_LOCAL_DEMO_PAYMENTS cannot be combined with a scratch database.');
    }
    if (allowScratch !== true || !scratchDatabase) {
      throw new MongoConfigurationError('Scratch MongoDB requires ALLOW_LOCAL_SCRATCH_DB=true and LOCAL_SCRATCH_DATABASE.');
    }
    const environment = String(env.NODE_ENV || '').trim().toLowerCase();
    if (!['development', 'test'].includes(environment)) {
      throw new MongoConfigurationError('Scratch MongoDB is allowed only in development or test.');
    }
    if (env.USE_LOCAL_DB !== 'true' || env.MONGODB_TARGET !== 'local') {
      throw new MongoConfigurationError('Scratch MongoDB requires exact USE_LOCAL_DB=true and MONGODB_TARGET=local.');
    }
    if (!SCRATCH_DATABASE_PATTERN.test(scratchDatabase)) {
      throw new MongoConfigurationError('LOCAL_SCRATCH_DATABASE must be a unique gsrtc_scratch_ name followed by 32 lowercase hexadecimal characters.');
    }
    if (env.MONGODB_URI) {
      throw new MongoConfigurationError('MONGODB_URI must be unset when a local scratch database is selected.');
    }
    const expectedUri = `mongodb://127.0.0.1:27017/${scratchDatabase}`;
    if (env.LOCAL_MONGODB_URI && env.LOCAL_MONGODB_URI !== expectedUri) {
      throw new MongoConfigurationError('LOCAL_MONGODB_URI conflicts with the verified scratch database target.');
    }
    return { mode: 'LOCAL_SCRATCH', uri: expectedUri, databaseName: scratchDatabase };
  }

  const isLocal = target === 'local' || localFlag === true;

  if (isLocal) {
    const environment = String(env.NODE_ENV || '').trim().toLowerCase();
    if (mainLocalOptIn !== 'true') {
      throw new MongoConfigurationError('Main local MongoDB requires explicit ALLOW_MAIN_LOCAL_DB=true; use a verified scratch database for demo or review.');
    }
    if (mainDemoPaymentOptIn === 'true' && (env.DEMO_PAYMENTS_ENABLED !== 'true' || enabledFeatures.size !== 1)) {
      throw new MongoConfigurationError('ALLOW_MAIN_LOCAL_DEMO_PAYMENTS requires DEMO_PAYMENTS_ENABLED=true and no other demo or review mode.');
    }
    if (environment !== 'development') {
      throw new MongoConfigurationError('Main local MongoDB opt-in is allowed only in development.');
    }
    // A generic URI may also be loaded from .env. It is intentionally ignored
    // in explicit local mode; only the separately validated local URI below
    // can select a database, so this cannot redirect startup to a remote host.
    const uri = env.LOCAL_MONGODB_URI;
    if (!uri) throw new MongoConfigurationError('LOCAL_MONGODB_URI must be explicitly set for the main local database; implicit defaults are disabled.');
    validateLocalUri(uri);
    return { mode: 'LOCAL', uri, databaseName: DEFAULT_DATABASE_NAME };
  }

  if (mainLocalOptIn === 'true') {
    throw new MongoConfigurationError('ALLOW_MAIN_LOCAL_DB is valid only with an explicit local database target.');
  }

  const uri = (env.MONGODB_URI || '').trim();
  if (!uri) {
    throw new MongoConfigurationError(
      'MONGODB_URI is required when remote MongoDB is explicitly selected.'
    );
  }
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) {
    throw new MongoConfigurationError('MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.');
  }
  try {
    const remoteUrl = new URL(uri);
    if (['127.0.0.1', 'localhost', '::1'].includes(remoteUrl.hostname)) {
      throw new MongoConfigurationError(
        'MONGODB_URI targets loopback; set USE_LOCAL_DB=true to select local MongoDB.'
      );
    }
  } catch (error) {
    if (error instanceof MongoConfigurationError) throw error;
    throw new MongoConfigurationError('MONGODB_URI is not a valid MongoDB connection URI.');
  }
  return { mode: 'REMOTE', uri, databaseName: DEFAULT_DATABASE_NAME };
};

export const resolveMongoBindHost = (env = process.env) => (
  resolveMongoConfig(env).mode.startsWith('LOCAL') ? '127.0.0.1' : undefined
);

export const resolveBackendStartupConfig = (env = process.env) => {
  const explicitLocalFlag = env.USE_LOCAL_DB === 'true' || env.USE_LOCAL_DB === 'false';
  const explicitTarget = env.MONGODB_TARGET === 'local' || env.MONGODB_TARGET === 'atlas';
  if (!explicitLocalFlag && !explicitTarget) {
    throw new MongoConfigurationError('Backend startup requires explicit USE_LOCAL_DB or MONGODB_TARGET selection; implicit database defaults are disabled.');
  }
  const config = resolveMongoConfig(env);
  resolveDemoPaymentStartupConfig(env, config);
  return config;
};

export const assertLocalDevelopmentMainDatabase = (config, env = process.env) => {
  const environment = String(env.NODE_ENV || '').trim().toLowerCase();
  if (environment !== 'development') return config;
  if (config?.mode !== 'LOCAL'
    || config.uri !== DEFAULT_LOCAL_MONGODB_URI
    || config.databaseName !== DEFAULT_DATABASE_NAME) {
    throw new MongoConfigurationError('Local development startup requires exactly 127.0.0.1:27017/gsrtc_tracker; scratch, remote, and alternate targets are refused.');
  }
  return config;
};

export const shouldRunPaymentReconciliationAtStartup = (env = process.env, resolvedConfig = null) => {
  const isLocalDevelopment = String(env.NODE_ENV || '').trim().toLowerCase() === 'development'
    && (resolvedConfig || resolveMongoConfig(env)).mode.startsWith('LOCAL');
  if (!isLocalDevelopment) return true;

  const setting = env.LOCAL_PAYMENT_RECONCILIATION_ENABLED;
  if (setting === undefined || setting === 'false') return false;
  if (setting === 'true') return true;
  throw new MongoConfigurationError('LOCAL_PAYMENT_RECONCILIATION_ENABLED must be exactly true or false in local development.');
};

export const resolveDemoPaymentStartupConfig = (env = process.env, resolvedConfig = null) => {
  const enabled = env.DEMO_PAYMENTS_ENABLED;
  if (enabled === undefined || enabled === 'false') return null;
  if (enabled !== 'true') {
    throw new MongoConfigurationError('DEMO_PAYMENTS_ENABLED must be exactly true or false.');
  }
  const environment = String(env.NODE_ENV || '').trim().toLowerCase();
  if (!['development', 'test'].includes(environment)) {
    throw new MongoConfigurationError('Demo payment is allowed only in development or test.');
  }
  const config = resolvedConfig || resolveMongoConfig(env);
  if (config.mode === 'LOCAL_SCRATCH') return config;
  if (config.mode === 'LOCAL'
    && env.NODE_ENV === 'development'
    && env.ALLOW_MAIN_LOCAL_DB === 'true'
    && env.ALLOW_MAIN_LOCAL_DEMO_PAYMENTS === 'true') {
    return config;
  }
  throw new MongoConfigurationError('Demo payment requires an explicitly selected, validated local scratch database or separately opted-in development main-local target.');
};
