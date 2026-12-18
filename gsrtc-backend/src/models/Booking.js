import mongoose from 'mongoose';

const bookingSchema = new mongoose.Schema(
  {
    pnr: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      required: true,
      index: true,
    },
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
    },
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      required: true,
    },
    boardingPoint: {
      type: String,
      required: true,
    },
    destination: {
      type: String,
      required: true,
    },
    journeyDate: {
      type: String,
      required: true,
    },
    departureTime: {
      type: String,
      required: true,
    },
    totalAmount: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['CONFIRMED', 'CANCELLED', 'PENDING', 'EXPIRED'],
      default: 'PENDING',
      index: true,
    },
    bookingMode: {
      type: String,
      enum: ['ONLINE_PAYMENT', 'LOCAL_DEMO', 'DEMO_PAYMENT'],
      default: 'ONLINE_PAYMENT',
    },
    holdExpiresAt: {
      type: Date,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    seats: [{ type: String, trim: true, uppercase: true }],
    bookedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

bookingSchema.index({ userId: 1, bookedAt: -1 });

export const Booking = mongoose.model('Booking', bookingSchema, 'bookings');
