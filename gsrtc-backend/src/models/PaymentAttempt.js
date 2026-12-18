import mongoose from 'mongoose';

const paymentAttemptSchema = new mongoose.Schema({
  bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true },
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  provider: { type: String, enum: ['RAZORPAY'], required: true, default: 'RAZORPAY' },
  idempotencyKey: { type: String, required: true, trim: true },
  amountMinor: { type: Number, required: true, min: 1 },
  currency: { type: String, required: true, enum: ['INR'], default: 'INR' },
  status: { type: String, enum: ['CREATING', 'PENDING', 'FAILED', 'CAPTURED', 'CONFIRMED', 'EXPIRED', 'REVIEW'], required: true, default: 'CREATING', index: true },
  providerOrderId: { type: String },
  providerPaymentId: { type: String },
  outcome: { type: String, enum: ['PENDING', 'FAILED', 'CAPTURED', 'EXPIRED', null], default: 'PENDING' },
  safeErrorCode: { type: String, default: null, maxlength: 80 },
  capturedAt: { type: Date, default: null },
  verifiedAt: { type: Date, default: null },
  confirmedAt: { type: Date, default: null },
}, { timestamps: true, collection: 'payment_attempts' });

// These uniqueness guarantees apply only to the new collection; the existing
// historical `payments` collection and documents are not migrated or rewritten.
paymentAttemptSchema.index({ bookingId: 1 }, { unique: true });
paymentAttemptSchema.index({ idempotencyKey: 1 }, { unique: true });
paymentAttemptSchema.index({ providerOrderId: 1 }, { unique: true, partialFilterExpression: { providerOrderId: { $type: 'string' } } });
paymentAttemptSchema.index({ providerPaymentId: 1 }, { unique: true, partialFilterExpression: { providerPaymentId: { $type: 'string' } } });

export const PaymentAttempt = mongoose.model('PaymentAttempt', paymentAttemptSchema);
