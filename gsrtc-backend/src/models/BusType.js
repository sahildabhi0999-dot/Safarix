import mongoose from 'mongoose';

const busTypeSchema = new mongoose.Schema(
  {
    typeName: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    totalSeats: {
      type: Number,
      required: true,
    },
    layoutPattern: {
      type: String,
      enum: ['2+2', '1+2'],
      default: '2+2',
    },
    amenities: [
      {
        type: String,
      },
    ],
  },
  {
    timestamps: true,
  }
);

export const BusType = mongoose.model('BusType', busTypeSchema, 'bus_types');
