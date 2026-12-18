import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';
import * as models from '../models/index.js';

dotenv.config();

async function testAtlasConnection() {
  try {
    console.log('Connecting to MongoDB Atlas...');
    await connectDB();

    const dbName = mongoose.connection.name;
    console.log(`Database Name: ${dbName}`);

    if (dbName !== 'gsrtc_tracker') {
      throw new Error(`Expected database name "gsrtc_tracker", but got "${dbName}".`);
    }

    console.log('Synchronizing indexes for all 23 models...');
    const modelKeys = Object.keys(models);
    for (const key of modelKeys) {
      const model = models[key];
      if (model && model.syncIndexes) {
        await model.syncIndexes();
      }
    }
    console.log(`Successfully synchronized indexes across all ${modelKeys.length} models.`);

    console.log('Running health check ping...');
    const adminDb = mongoose.connection.db.admin();
    const pingResult = await adminDb.ping();
    console.log('Atlas Admin Ping Result:', pingResult);

    console.log('\n--- VERIFICATION RESULT ---');
    console.log('MongoDB Atlas connection: SUCCESS');
    console.log('Database Name: gsrtc_tracker');
    console.log('Indexes Initialized: SUCCESS');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n--- VERIFICATION RESULT ---');
    console.error('MongoDB Atlas connection: FAILED');
    console.error(`Error Details: ${error.message}`);
    process.exit(1);
  }
}

testAtlasConnection();
