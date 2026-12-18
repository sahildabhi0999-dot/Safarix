import mongoose from 'mongoose';

const paymentSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    transactionId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    paymentMethod: {
      type: String,
      enum: ['UPI', 'CARD', 'NETBANKING', 'CASH', 'RAZORPAY', 'DEMO_PAYMENT', 'WALLET'],
      default: 'UPI',
    },
    paymentOption: { type: String, enum: ['UPI', 'CARD', 'NETBANKING'], default: null },
    currency: { type: String, enum: ['INR'], default: 'INR' },
    amount: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['PAID', 'DEMO', 'FAILED', 'REFUNDED'],
      default: 'PAID',
    },
    paidAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export const Payment = mongoose.model('Payment', paymentSchema, 'payments');
