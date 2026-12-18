import mongoose from 'mongoose';

const ticketSchema = new mongoose.Schema(
  {
    ticketNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      index: true,
    },
    ticketCategory: {
      type: String,
      enum: ['INTERCITY', 'LOCAL'],
      required: true,
      index: true,
    },
    bookingId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Booking',
      default: null,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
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
    fromStop: {
      type: String,
      required: true,
    },
    toStop: {
      type: String,
      required: true,
    },
    fare: {
      type: Number,
      required: true,
    },
    conductorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conductor',
      default: null,
    },
    qrCodeData: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['ISSUED', 'USED', 'CANCELLED'],
      default: 'ISSUED',
    },
    issuedAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const Ticket = mongoose.model('Ticket', ticketSchema, 'tickets');
