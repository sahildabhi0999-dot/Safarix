import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';

dotenv.config();

const auditSchema = new mongoose.Schema({
  marker: { type: String, required: true },
  timestamp: { type: Date, default: Date.now },
});

const AuditTestRecord = mongoose.model('AuditTestRecord', auditSchema, '_audit_connectivity_tests');

async function testConnectivity() {
  console.log('\n======================================================');
  console.log(' Non-Destructive Database Connectivity & Write Verification');
  console.log('======================================================\n');

  try {
    const conn = await connectDB();
    const db = conn.connection.db;
    const dbName = conn.connection.name;

    console.log(`\nTarget Database Confirmed: "${dbName}"`);
    console.log(`Connection ReadyState: ${conn.connection.readyState} (1 = Connected)`);

    // 1. Insert temporary test record
    const testId = new mongoose.Types.ObjectId();
    console.log(`\n[Step 1] Creating temporary test record (ID: ${testId})...`);
    const createdRecord = await AuditTestRecord.create({
      _id: testId,
      marker: 'AUDIT_CONNECTIVITY_PROBE',
      timestamp: new Date(),
    });

    if (!createdRecord || createdRecord._id.toString() !== testId.toString()) {
      throw new Error('Failed to create temporary test record in database.');
    }
    console.log('  ✅ Temporary test record created successfully in database.');

    // 2. Read back and verify persistence
    console.log('\n[Step 2] Verifying record existence in database...');
    const foundRecord = await AuditTestRecord.findById(testId);
    if (!foundRecord || foundRecord.marker !== 'AUDIT_CONNECTIVITY_PROBE') {
      throw new Error('Verification failed: Temporary test record was not found after creation.');
    }
    console.log('  ✅ Read verification confirmed: Record is actively present.');

    // 3. Delete temporary test record
    console.log('\n[Step 3] Safely removing temporary test record...');
    const deleteResult = await AuditTestRecord.findByIdAndDelete(testId);
    if (!deleteResult) {
      throw new Error('Failed to delete temporary test record.');
    }
    console.log('  ✅ Temporary test record removed successfully.');

    // 4. Verify clean state
    console.log('\n[Step 4] Confirming complete cleanup...');
    const postDeleteCheck = await AuditTestRecord.findById(testId);
    if (postDeleteCheck !== null) {
      throw new Error('Cleanup check failed: Test record still present after deletion.');
    }
    console.log('  ✅ Cleanup verified: 0 residual test records remaining.');

    // Drop the temporary probe collection to leave database pristine
    try {
      await db.dropCollection('_audit_connectivity_tests');
      console.log('  ✅ Probe collection dropped: Database is completely pristine.');
    } catch {
      // Collection already empty
    }

    console.log('\n======================================================');
    console.log(' CONNECTIVITY & WRITE/DELETE VERIFICATION: SUCCESS');
    console.log('======================================================\n');

    await mongoose.disconnect();
    process.exit(0);
  } catch (error) {
    console.error('\n❌ Connectivity test error:', error.message);
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    process.exit(1);
  }
}

testConnectivity();
