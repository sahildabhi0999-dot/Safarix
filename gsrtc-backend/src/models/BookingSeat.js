import mongoose from 'mongoose';

const bookingSeatSchema = new mongoose.Schema(
  {
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      required: true,
      index: true,
    },
    seatNumber: {
      type: String,
      required: true,
      trim: true,
    },
    passengerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BookingPassenger',
      default: null,
    },
    status: {
      type: String,
      enum: ['HELD', 'BOOKED'],
      default: 'HELD',
    },
    holdExpiresAt: {
      type: Date,
      default: null,
      index: { expires: 0 },
    },
  },
  {
    timestamps: true,
  }
);

// Strict unique constraint: Only one active seat reservation allowed per scheduleId + seatNumber
bookingSeatSchema.index({ scheduleId: 1, seatNumber: 1 }, { unique: true });

export const BookingSeat = mongoose.model('BookingSeat', bookingSeatSchema, 'booking_seats');
