import mongoose from 'mongoose';

const maintenanceRecordSchema = new mongoose.Schema(
  {
    busId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Bus',
      required: true,
      index: true,
    },
    workType: {
      type: String,
      enum: ['ROUTINE', 'REPAIR', 'ACCIDENT', 'INSPECTION'],
      default: 'ROUTINE',
    },
    startDate: {
      type: Date,
      required: true,
    },
    completionDate: {
      type: Date,
      default: null,
    },
    cost: {
      type: Number,
      default: 0,
    },
    description: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['SCHEDULED', 'IN_PROGRESS', 'COMPLETED'],
      default: 'SCHEDULED',
      index: true,
    },
  },
  {
    timestamps: true,
  }
);

export const MaintenanceRecord = mongoose.model('MaintenanceRecord', maintenanceRecordSchema, 'maintenance_records');
