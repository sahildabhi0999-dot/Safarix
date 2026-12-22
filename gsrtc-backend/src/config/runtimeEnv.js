import dotenv from 'dotenv';
import { fileURLToPath } from 'node:url';

const DEFAULT_ENV_PATH = fileURLToPath(new URL('../../.env', import.meta.url));

// Load the private backend environment quietly; process values take precedence.
export const loadBackendEnvironment = ({
  env = process.env,
  envPath = DEFAULT_ENV_PATH,
  config = dotenv.config,
} = {}) => {
  const result = config({ path: envPath, quiet: true, processEnv: env });
  if (result.error && result.error.code !== 'ENOENT') {
    throw new Error('Unable to load backend runtime configuration.');
  }
  return { loaded: Boolean(result.parsed) };
};
