import { createPaymentLifecycleService, PaymentLifecycleError } from '../payments/paymentLifecycleService.js';
import { mongoosePaymentStore } from '../payments/mongoosePaymentStore.js';
import { createRazorpayTestAdapter } from '../payments/razorpayScaffold.js';
import { ensureRequestId, logInternalError, sendInternalServerError } from '../middleware/httpSecurity.js';
import { createDemoPaymentService, DemoPaymentError, isDemoPaymentEnabled } from '../payments/demoPaymentService.js';
import { createWalletPaymentService, WalletPaymentError } from '../payments/walletPaymentService.js';
import mongoose from 'mongoose';

const provider = createRazorpayTestAdapter();
const lifecycle = createPaymentLifecycleService({ store: mongoosePaymentStore, provider });
const demoPaymentService = createDemoPaymentService({ store: mongoosePaymentStore });
const walletPaymentService = createWalletPaymentService({ store: mongoosePaymentStore });

const sendError = (req, res, error) => {
  if (error instanceof WalletPaymentError || error instanceof DemoPaymentError || error instanceof PaymentLifecycleError) {
    return res.status(error.status).json({ success: false, code: error.code, message: publicMessage(error.code) });
  }
  if (error?.name === 'ValidationError' || error?.name === 'CastError') return res.status(400).json({ success: false, code: 'INVALID_PAYMENT_REQUEST', message: 'Invalid payment request.' });
  return sendInternalServerError(req, res, error, 'payments.request');
};

function publicMessage(code) {
  const messages = {
    PAYMENT_PROVIDER_TEST_MODE_DISABLED: 'Online payment is unavailable until backend Razorpay test mode is configured.',
    BOOKING_NOT_FOUND: 'Booking not found.',
    BOOKING_NOT_PAYABLE: 'This booking is not eligible for payment.',
    BOOKING_HOLD_EXPIRED: 'The seat hold has expired. Search again for availability.',
    BOOKING_FARE_MISMATCH: 'The booking fare no longer matches the schedule. Create a new booking.',
    BOOKING_SEATS_NOT_HELD: 'The booking seats are no longer held.',
    PAYMENT_ATTEMPT_ALREADY_EXISTS: 'A payment attempt already exists for this booking.',
    PAYMENT_ATTEMPT_AMOUNT_MISMATCH: 'The existing payment attempt does not match this booking amount.',
    PAYMENT_RETRY_NOT_AVAILABLE: 'Payment cannot be retried for this booking.',
    PAYMENT_ORDER_NOT_FOUND: 'No payment order exists for this booking.',
    INVALID_CHECKOUT_SIGNATURE: 'Payment verification failed.',
    PAYMENT_PROVIDER_UNAVAILABLE: 'Payment provider is temporarily unavailable.',
    DEMO_PAYMENT_DISABLED: 'Demo payment is disabled for this environment or database.',
    DEMO_PAYMENT_NOT_AVAILABLE: 'Demo payment is unavailable for a booking with a provider payment attempt.',
    INVALID_PAYMENT_CURRENCY: 'Only INR is accepted for this booking.',
    INVALID_DEMO_PAYMENT_OPTION: 'Choose a valid demo payment option.',
    DEMO_PAYMENT_RECORD_MISMATCH: 'The existing demo payment does not match this booking.',
    BOOKING_CONFIRMATION_FAILED: 'The booking could not be confirmed. Retry the same demo payment request.',
    CAPTURED_PAYMENT_MISMATCH: 'The provider payment does not match this booking and needs review.',
    INVALID_WEBHOOK_SIGNATURE: 'Webhook signature verification failed.',
    INVALID_WEBHOOK_EVENT_ID: 'Webhook event identifier is invalid.',
    WEBHOOK_PROCESSING: 'Webhook event is already being processed. Retry shortly.',
    INSUFFICIENT_WALLET_BALANCE: 'Insufficient Safarix Wallet balance for this booking.',
    WALLET_PAYMENT_NOT_AVAILABLE: 'Wallet payment is unavailable for this booking.',
  };
  return messages[code] || 'Unable to process this payment request.';
}

export const getPaymentConfig = (req, res) => res.json({
  success: true,
  data: { provider: 'RAZORPAY', enabled: provider.configured(), mode: provider.configured() ? 'test' : 'disabled', keyId: provider.keyId() },
});

export const startBookingPayment = async (req, res) => {
  try {
    const data = await lifecycle.start({ bookingId: req.params.bookingId, userId: req.user.id });
    return res.status(201).json({ success: true, data });
  } catch (error) { return sendError(req, res, error); }
};

export const payBookingWithWallet = async (req, res) => {
  try {
    const data = await walletPaymentService.pay({
      bookingId: req.params.bookingId,
      userId: req.user.id,
      amount: req.body?.amount,
    });
    return res.status(200).json({ success: true, data });
  } catch (error) { return sendError(req, res, error); }
};

export const completeDemoPayment = async (req, res) => {
  if (!isDemoPaymentEnabled(process.env, mongoose.connection)) {
    return res.status(404).json({ success: false, code: 'DEMO_PAYMENT_DISABLED', message: publicMessage('DEMO_PAYMENT_DISABLED') });
  }
  try {
    const data = await demoPaymentService.pay({
      bookingId: req.params.bookingId,
      userId: req.user.id,
      currency: req.body?.currency,
      amount: req.body?.amount,
      paymentOption: req.body?.paymentOption,
    });
    return res.status(200).json({ success: true, data: { ...data, notice: 'DEMO PAYMENT — NOT ACTUAL PAYMENT' } });
  } catch (error) { return sendError(req, res, error); }
};

export const retryBookingPayment = async (req, res) => {
  try {
    const data = await lifecycle.retry({ bookingId: req.params.bookingId, userId: req.user.id });
    return res.status(200).json({ success: true, data });
  } catch (error) { return sendError(req, res, error); }
};

export const getBookingPaymentStatus = async (req, res) => {
  try {
    const data = await lifecycle.paymentStatus({ bookingId: req.params.bookingId, userId: req.user.id });
    return res.json({ success: true, data });
  } catch (error) { return sendError(req, res, error); }
};

export const verifyBookingPayment = async (req, res) => {
  try {
    const data = await lifecycle.verifyCheckout({ bookingId: req.params.bookingId, userId: req.user.id, paymentId: req.body?.razorpay_payment_id, signature: req.body?.razorpay_signature });
    return res.json({ success: true, data });
  } catch (error) { return sendError(req, res, error); }
};

export const receiveRazorpayWebhook = async (req, res) => {
  try {
    const data = await lifecycle.handleWebhook({ rawBody: req.rawBody, signature: req.get('x-razorpay-signature'), eventId: req.get('x-razorpay-event-id'), body: req.body });
    return res.status(200).json({ success: true, data });
  } catch (error) {
    if (error instanceof PaymentLifecycleError) return sendError(req, res, error);
    // Retryable server errors get a 5xx so the provider can redeliver.
    ensureRequestId(req, res);
    logInternalError(req, error, 'payments.webhook');
    return res.status(503).json({ success: false, code: 'WEBHOOK_RETRY_REQUIRED', message: 'Webhook processing will be retried.', requestId: req.requestId });
  }
};
