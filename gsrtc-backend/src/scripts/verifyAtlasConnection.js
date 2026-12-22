import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolveMongoConfig } from '../config/dbConfig.js';

dotenv.config({ path: fileURLToPath(new URL('../../.env', import.meta.url)), quiet: true });

try {
  const config = resolveMongoConfig(process.env);
  await mongoose.connect(config.uri, {
    dbName: config.databaseName,
    autoIndex: false,
    autoCreate: false,
    serverSelectionTimeoutMS: 5000,
    connectTimeoutMS: 5000,
  });
  const ping = await mongoose.connection.db.admin().ping();
  if (mongoose.connection.name !== config.databaseName || ping.ok !== 1) throw new Error('verification failed');
  console.log('MongoDB Atlas connection verified. Database: gsrtc_tracker. Ping: OK.');
} catch {
  console.error('MongoDB Atlas verification failed. Check Atlas availability, network access, and the private ATLAS_MONGODB_URI setting.');
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
