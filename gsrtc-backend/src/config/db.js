import mongoose from 'mongoose';
import { assertLocalDevelopmentMainDatabase, resolveMongoConfig } from './dbConfig.js';

export const connectDB = async ({
  env = process.env,
  mongooseClient = mongoose,
  logger = console,
  resolvedConfig = null,
  requireLocalDevelopmentMainDatabase = false,
} = {}) => {
  const config = resolvedConfig || resolveMongoConfig(env);
  if (requireLocalDevelopmentMainDatabase) assertLocalDevelopmentMainDatabase(config, env);
  const environment = env.NODE_ENV || 'development';

  logger.log(`[Database Setup] Environment: ${environment} | Mode: ${config.mode} | Database: ${config.databaseName}`);

  try {
    const conn = await mongooseClient.connect(config.uri, {
      dbName: config.databaseName,
      ...(config.mode.startsWith('LOCAL') ? { directConnection: true } : {}),
      autoIndex: !config.mode.startsWith('LOCAL'),
      autoCreate: !config.mode.startsWith('LOCAL'),
      serverSelectionTimeoutMS: 5000,
    });
    logger.log(`[Database Connected] Mode: ${config.mode} | Database: ${conn.connection.name} | Status: Connected`);
    return conn;
  } catch (cause) {
    const message = config.mode.startsWith('LOCAL')
      ? `Failed to connect to local MongoDB at 127.0.0.1:27017 database ${config.databaseName}. Ensure the local MongoDB service is running; no remote fallback was attempted.`
      : 'Failed to connect to the explicitly configured remote MongoDB database gsrtc_tracker.';
    logger.error(`[Database Error] ${message}`);
    const error = new Error(message, { cause });
    error.name = 'MongoConnectionError';
    throw error;
  }
};
