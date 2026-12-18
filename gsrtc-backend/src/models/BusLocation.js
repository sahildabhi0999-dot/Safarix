import mongoose from 'mongoose';

const busLocationSchema = new mongoose.Schema(
  {
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    scheduleId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Schedule',
      default: null,
    },
    trackingSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'TrackingSession',
      required: true,
      index: true,
    },
    latitude: {
      type: Number,
      required: true,
      min: -90,
      max: 90,
    },
    longitude: {
      type: Number,
      required: true,
      min: -180,
      max: 180,
    },
    speedKmh: {
      type: Number,
      default: 0,
    },
    headingDegrees: {
      type: Number,
      default: 0,
    },
    currentStopName: {
      type: String,
      default: '',
    },
    nextStopName: {
      type: String,
      default: '',
    },
    etaNextStopMinutes: {
      type: Number,
      default: 0,
    },
    timestamp: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

busLocationSchema.index({ busId: 1, timestamp: -1 });
busLocationSchema.index({ scheduleId: 1, timestamp: -1 });

export const BusLocation = mongoose.model('BusLocation', busLocationSchema, 'bus_locations');
