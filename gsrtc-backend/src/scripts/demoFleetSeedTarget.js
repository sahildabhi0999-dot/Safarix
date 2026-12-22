import { resolveMongoConfig } from '../config/dbConfig.js';

export const resolveDemoFleetSeedTarget = (env = process.env) => {
  const config = resolveMongoConfig(env);
  if (config.mode === 'ATLAS'
    && env.NODE_ENV === 'development'
    && env.ALLOW_MAIN_DEMO_FLEET_SEED === 'true') return config;
  throw new Error('Demo fleet seeding requires the explicit development-only ALLOW_MAIN_DEMO_FLEET_SEED=true opt-in for Atlas.');
};
