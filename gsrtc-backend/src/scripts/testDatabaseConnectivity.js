import dotenv from 'dotenv';
import mongoose from 'mongoose';
import { fileURLToPath } from 'node:url';
import { resolveMongoConfig } from '../config/dbConfig.js';

const envPath = fileURLToPath(new URL('../../.env', import.meta.url));
dotenv.config({ path: envPath, quiet: true });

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
  console.log(`Atlas connectivity verified: provider=Atlas database=${mongoose.connection.name} ping=${ping.ok === 1 ? 'ok' : 'failed'}`);
} catch {
  console.error('Atlas connectivity verification failed. Check network access and the private ATLAS_MONGODB_URI setting. No database writes were attempted.');
  process.exitCode = 1;
} finally {
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect();
}
