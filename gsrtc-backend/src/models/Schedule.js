import mongoose from 'mongoose';

const scheduleSchema = new mongoose.Schema(
  {
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      required: true,
      index: true,
    },
    driverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
    },
    conductorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conductor',
      default: null,
    },
    travelDate: {
      type: String,
      required: true,
      index: true,
    },
    departureTime: {
      type: String,
      required: true,
    },
    arrivalTime: {
      type: String,
      required: true,
    },
    baseFare: {
      type: Number,
      required: true,
    },
    totalSeats: {
      type: Number,
      required: true,
    },
    availableSeats: {
      type: Number,
      required: true,
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'RUNNING', 'COMPLETED', 'CANCELLED', 'DELAYED'],
      default: 'SCHEDULED',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

scheduleSchema.index({ routeId: 1, travelDate: 1, status: 1 });
scheduleSchema.index({ busId: 1, travelDate: 1 });

export const Schedule = mongoose.model('Schedule', scheduleSchema, 'schedules');
