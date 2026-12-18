import mongoose from 'mongoose';

const crowdUpdateSchema = new mongoose.Schema(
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
    passengerCount: {
      type: Number,
      required: true,
    },
    occupancyPercentage: {
      type: Number,
      required: true,
    },
    crowdLevel: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'FULL'],
      default: 'LOW',
    },
    reportedByConductorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conductor',
      default: null,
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

export const CrowdUpdate = mongoose.model('CrowdUpdate', crowdUpdateSchema, 'crowd_updates');
