export const DATABASE_NAME = 'gsrtc_tracker';

const LEGACY_DATABASE_SETTINGS = [
  'USE_LOCAL_DB',
  'LOCAL_MONGODB_URI',
  'MONGODB_TARGET',
  'MONGODB_URI',
  'ALLOW_MAIN_LOCAL_DB',
  'ALLOW_LOCAL_SCRATCH_DB',
  'LOCAL_SCRATCH_DATABASE',
  'LOCAL_PAYMENT_RECONCILIATION_ENABLED',
  'ALLOW_MAIN_LOCAL_DEMO_PAYMENTS',
];

export class MongoConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'MongoConfigurationError';
  }
}

const assertNoLegacyDatabaseSettings = (env) => {
  const configured = LEGACY_DATABASE_SETTINGS.filter((name) => (
    env[name] !== undefined && String(env[name]).trim() !== ''
  ));
  if (configured.length) {
    throw new MongoConfigurationError(
      `Obsolete MongoDB settings are not supported: ${configured.join(', ')}. Remove them; Safarix uses Atlas only.`
    );
  }
};

const isLoopbackHost = (hostname) => {
  const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '').replace(/\.$/, '');
  return host === 'localhost'
    || host.endsWith('.localhost')
    || host === '::1'
    || /^127(?:\.\d{1,3}){3}$/.test(host);
};

export const resolveMongoConfig = (env = process.env) => {
  assertNoLegacyDatabaseSettings(env);

  const uri = String(env.ATLAS_MONGODB_URI || '').trim();
  if (!uri) {
    throw new MongoConfigurationError(
      'ATLAS_MONGODB_URI is required. Safarix does not fall back to a local database.'
    );
  }
  if (!/^mongodb(?:\+srv)?:\/\//i.test(uri)) {
    throw new MongoConfigurationError('ATLAS_MONGODB_URI must use the mongodb:// or mongodb+srv:// scheme.');
  }

  let parsed;
  try {
    parsed = new URL(uri);
  } catch {
    throw new MongoConfigurationError('ATLAS_MONGODB_URI is not a valid MongoDB connection URI.');
  }
  if (!parsed.hostname || isLoopbackHost(parsed.hostname)) {
    throw new MongoConfigurationError('ATLAS_MONGODB_URI must point to a remote Atlas host, never localhost.');
  }

  return { mode: 'ATLAS', uri, databaseName: DATABASE_NAME };
};

export const resolveBackendStartupConfig = (env = process.env) => resolveMongoConfig(env);

export const shouldRunPaymentReconciliationAtStartup = (env = process.env) => {
  const setting = env.PAYMENT_RECONCILIATION_ENABLED;
  if (setting !== undefined && setting !== 'true' && setting !== 'false') {
    throw new MongoConfigurationError('PAYMENT_RECONCILIATION_ENABLED must be exactly true or false.');
  }
  if (setting !== undefined) return setting === 'true';
  return String(env.NODE_ENV || '').trim().toLowerCase() === 'production';
};

export const resolveDemoPaymentStartupConfig = (env = process.env, resolvedConfig = null) => {
  const enabled = env.DEMO_PAYMENTS_ENABLED;
  if (enabled === undefined || enabled === 'false') return null;
  if (enabled !== 'true') {
    throw new MongoConfigurationError('DEMO_PAYMENTS_ENABLED must be exactly true or false.');
  }
  const environment = String(env.NODE_ENV || 'development').trim().toLowerCase();
  if (!['development', 'test'].includes(environment)) {
    throw new MongoConfigurationError('Demo payment is allowed only in development or test.');
  }
  if (env.ALLOW_SHARED_ATLAS_DEMO_WRITES !== 'true') {
    throw new MongoConfigurationError('Atlas demo payments require the explicit shared-database write opt-in.');
  }
  return resolvedConfig || resolveMongoConfig(env);
};
