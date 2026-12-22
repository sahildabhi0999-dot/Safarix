import mongoose from 'mongoose';
import dotenv from 'dotenv';
import { connectDB } from '../config/db.js';
import { BookingSeat } from '../models/index.js';

dotenv.config();
process.env.NODE_ENV = 'test';
process.env.DEMO_REVIEW_MODE = 'true';

/**
 * Robust Atomic Seat Lock Function
 * Works on both standalone MongoDB (Local Dev) and MongoDB Atlas Replica Sets (Production).
 * Combines MongoDB unique index on { scheduleId: 1, seatNumber: 1 } with atomic findOneAndUpdate.
 */
async function attemptHoldSeat(scheduleId, seatNumber, bookingId) {
  const now = new Date();
  const tenMinsLater = new Date(now.getTime() + 10 * 60 * 1000);

  try {
    // Phase 1: Try atomically overwriting an EXPIRED hold for this schedule + seat
    const updatedExpired = await BookingSeat.findOneAndUpdate(
      {
        scheduleId,
        seatNumber,
        status: 'HELD',
        holdExpiresAt: { $lte: now },
      },
      {
        $set: {
          bookingId,
          holdExpiresAt: tenMinsLater,
        },
      },
      { new: true }
    );

    if (updatedExpired) {
      return { success: true, seat: updatedExpired };
    }

    // Phase 2: Attempt inserting new HELD seat.
    // Unique index on { scheduleId: 1, seatNumber: 1 } guarantees physical race-condition prevention.
    const newSeat = await BookingSeat.create({
      bookingId,
      scheduleId,
      seatNumber,
      status: 'HELD',
      holdExpiresAt: tenMinsLater,
    });

    return { success: true, seat: newSeat };
  } catch (error) {
    // Handle E11000 Duplicate Key Error (Race condition caught by database index)
    if (error.code === 11000) {
      const existing = await BookingSeat.findOne({ scheduleId, seatNumber });
      if (existing && (existing.status === 'BOOKED' || (existing.status === 'HELD' && existing.holdExpiresAt > now))) {
        return { success: false, error: `Seat ${seatNumber} is already reserved or held by another user.` };
      }
    }
    return { success: false, error: error.message };
  }
}

async function runConcurrencyTest() {
  await connectDB();
  console.log('\n--- Starting Concurrent Seat Reservation Race Condition Test ---');

  const dummyScheduleId = new mongoose.Types.ObjectId();
  const bookingId1 = new mongoose.Types.ObjectId();
  const bookingId2 = new mongoose.Types.ObjectId();
  const targetSeat = '3B';

  // Ensure indexes are built
  await BookingSeat.syncIndexes();

  // Clean up any test artifacts
  await BookingSeat.deleteMany({ scheduleId: dummyScheduleId });

  console.log(`Firing 2 simultaneous requests for Schedule: ${dummyScheduleId}, Seat: ${targetSeat}...`);

  // Fire both requests at the exact same millisecond
  const [res1, res2] = await Promise.all([
    attemptHoldSeat(dummyScheduleId, targetSeat, bookingId1),
    attemptHoldSeat(dummyScheduleId, targetSeat, bookingId2),
  ]);

  console.log('\nResults:');
  console.log('Request 1 Result:', res1);
  console.log('Request 2 Result:', res2);

  const successCount = [res1.success, res2.success].filter(Boolean).length;
  const failureCount = [res1.success, res2.success].filter((s) => !s).length;

  console.log(`\nSuccess Count: ${successCount} (Expected: 1)`);
  console.log(`Failure Count: ${failureCount} (Expected: 1)`);

  const recordsInDb = await BookingSeat.find({ scheduleId: dummyScheduleId, seatNumber: targetSeat });
  console.log(`Records in Database for ${targetSeat}:`, recordsInDb.length, '(Expected: 1)');

  if (successCount === 1 && failureCount === 1 && recordsInDb.length === 1) {
    console.log('\n✅ TEST PASSED: Race condition prevented successfully! Only 1 request succeeded.');
  } else {
    console.log('\n❌ TEST FAILED: Race condition allowed double booking.');
  }

  // Cleanup
  await BookingSeat.deleteMany({ scheduleId: dummyScheduleId });
  await mongoose.disconnect();
  process.exit(0);
}

runConcurrencyTest().catch((err) => {
  console.error('Test execution error:', err);
  process.exit(1);
});
