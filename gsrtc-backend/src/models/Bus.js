import mongoose from 'mongoose';

const busSchema = new mongoose.Schema(
  {
    busNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    registrationNumber: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
    },
    busName: {
      type: String,
      required: true,
      trim: true,
    },
    busTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusType',
      required: true,
    },
    busCategory: {
      type: String,
      enum: ['INTERCITY', 'LOCAL'],
      default: 'INTERCITY',
      index: true,
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'INACTIVE', 'MAINTENANCE', 'ON_TRIP'],
      default: 'ACTIVE',
      index: true,
    },
    currentCrowdStatus: {
      type: String,
      enum: ['LOW', 'MEDIUM', 'HIGH', 'FULL'],
      default: 'LOW',
    },
    assignedDriverId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Driver',
      default: null,
    },
    assignedConductorId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Conductor',
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

busSchema.index({ busCategory: 1, status: 1 });

export const Bus = mongoose.model('Bus', busSchema, 'buses');
