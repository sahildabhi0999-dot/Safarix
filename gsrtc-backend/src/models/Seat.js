import mongoose from 'mongoose';

const seatSchema = new mongoose.Schema(
  {
    busTypeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'BusType',
      required: true,
      index: true,
    },
    seatNumber: {
      type: String,
      required: true,
      trim: true,
    },
    rowIndex: {
      type: Number,
      required: true,
    },
    columnIndex: {
      type: Number,
      required: true,
    },
    deck: {
      type: String,
      enum: ['LOWER', 'UPPER'],
      default: 'LOWER',
    },
    seatCategory: {
      type: String,
      enum: ['SEATER', 'SLEEP_SINGLE', 'SLEEP_DOUBLE'],
      default: 'SEATER',
    },
  },
  {
    timestamps: true,
  }
);

seatSchema.index({ busTypeId: 1, seatNumber: 1 }, { unique: true });

export const Seat = mongoose.model('Seat', seatSchema, 'seats');
