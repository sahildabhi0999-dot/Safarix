import mongoose from 'mongoose';

const paymentWebhookEventSchema = new mongoose.Schema({
  provider: { type: String, enum: ['RAZORPAY'], required: true },
  eventId: { type: String, required: true, trim: true },
  payloadHash: { type: String, required: true },
  state: { type: String, enum: ['RECEIVED', 'PROCESSING', 'PROCESSED', 'IGNORED', 'RETRY'], default: 'RECEIVED', index: true },
  processingToken: { type: String, default: null, select: false },
  processingStartedAt: { type: Date, default: null, index: true },
  processingAttempts: { type: Number, default: 0, min: 0 },
  safeErrorCode: { type: String, default: null, maxlength: 80 },
  processedAt: { type: Date, default: null },
}, { timestamps: true, collection: 'payment_webhook_events' });

paymentWebhookEventSchema.index({ provider: 1, eventId: 1 }, { unique: true });

export const PaymentWebhookEvent = mongoose.model('PaymentWebhookEvent', paymentWebhookEventSchema);
