import mongoose from 'mongoose';

const trackingSessionSchema = new mongoose.Schema(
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
    conductorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conductor',
      default: null,
    },
    startTime: {
      type: Date,
      default: Date.now,
    },
    endTime: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'COMPLETED', 'TERMINATED_EARLY'],
      default: 'ACTIVE',
      index: true,
    },
    earlyEndReason: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

trackingSessionSchema.index({ busId: 1, status: 1 });

export const TrackingSession = mongoose.model('TrackingSession', trackingSessionSchema, 'tracking_sessions');
