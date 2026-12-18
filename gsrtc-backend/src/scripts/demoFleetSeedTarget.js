import { resolveMongoConfig } from '../config/dbConfig.js';

export const resolveDemoFleetSeedTarget = (env = process.env) => {
  const config = resolveMongoConfig(env);
  if (config.mode === 'LOCAL_SCRATCH') return config;
  if (config.mode === 'LOCAL'
    && env.NODE_ENV === 'development'
    && env.ALLOW_MAIN_LOCAL_DB === 'true'
    && env.ALLOW_MAIN_DEMO_FLEET_SEED === 'true') return config;
  throw new Error('Demo fleet seeding requires an explicitly selected LOCAL_SCRATCH database or the dedicated development main-database seed opt-in.');
};
