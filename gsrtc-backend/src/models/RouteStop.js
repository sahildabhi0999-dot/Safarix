import mongoose from 'mongoose';

const routeStopSchema = new mongoose.Schema(
  {
    routeId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Route',
      required: true,
      index: true,
    },
    stopName: {
      type: String,
      required: true,
      trim: true,
    },
    stopOrder: {
      type: Number,
      required: true,
    },
    distanceFromSourceKm: {
      type: Number,
      default: 0,
    },
    minutesFromPrevStop: {
      type: Number,
      default: 0,
    },
    fareFromSource: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

routeStopSchema.index({ routeId: 1, stopOrder: 1 }, { unique: true });

export const RouteStop = mongoose.model('RouteStop', routeStopSchema, 'route_stops');
