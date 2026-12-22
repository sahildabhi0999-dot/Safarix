import mongoose from 'mongoose';
import { resolveMongoConfig } from './dbConfig.js';

export const connectDB = async ({
  env = process.env,
  mongooseClient = mongoose,
  logger = console,
  resolvedConfig = null,
} = {}) => {
  const config = resolvedConfig || resolveMongoConfig(env);
  const environment = env.NODE_ENV || 'development';

  logger.log(`[Database Setup] Environment: ${environment} | Database: ${config.databaseName} | Provider: MongoDB Atlas`);

  try {
    const conn = await mongooseClient.connect(config.uri, {
      dbName: config.databaseName,
      // Atlas indexes and collections are managed explicitly; normal startup
      // must not create or reconcile database metadata as a side effect.
      autoIndex: false,
      autoCreate: false,
      serverSelectionTimeoutMS: 5000,
    });
    logger.log(`[Database Connected] Provider: MongoDB Atlas | Database: ${conn.connection.name} | Status: Connected`);
    return conn;
  } catch (cause) {
    const message = 'Failed to connect to MongoDB Atlas database gsrtc_tracker. Check Atlas availability, network access, and the private ATLAS_MONGODB_URI setting.';
    logger.error(`[Database Error] ${message}`);
    const error = new Error(message, { cause });
    error.name = 'MongoConnectionError';
    throw error;
  }
};
