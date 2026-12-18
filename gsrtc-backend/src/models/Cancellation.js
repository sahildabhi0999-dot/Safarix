import mongoose from 'mongoose';

const cancellationSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      unique: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    cancelledAt: {
      type: Date,
      default: Date.now,
    },
    reason: {
      type: String,
      default: 'Passenger requested cancellation',
    },
    refundAmount: {
      type: Number,
      required: true,
    },
    refundStatus: {
      type: String,
      enum: ['PENDING', 'PROCESSED', 'FAILED'],
      default: 'PROCESSED',
    },
    providerRefundId: { type: String, default: '' },
    refundFailureReason: { type: String, default: '' },
    refundProcessedAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

export const Cancellation = mongoose.model('Cancellation', cancellationSchema, 'cancellations');
