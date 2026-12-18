import mongoose from 'mongoose';

const sosAlertSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    bookingId: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', default: null },
    busId: { type: mongoose.Schema.Types.ObjectId, ref: 'Bus', default: null },
    latitude: { type: Number, default: null, min: -90, max: 90 },
    longitude: { type: Number, default: null, min: -180, max: 180 },
    message: { type: String, trim: true, default: '', maxlength: 500 },
    status: { type: String, enum: ['OPEN', 'ACKNOWLEDGED', 'RESOLVED'], default: 'OPEN', index: true },
    adminNote: { type: String, trim: true, default: '', maxlength: 500 },
  },
  { timestamps: true }
);

export const SosAlert = mongoose.model('SosAlert', sosAlertSchema, 'sos_alerts');
