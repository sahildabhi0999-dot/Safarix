import express from 'express';
import { completeDemoPayment, getBookingPaymentStatus, getPaymentConfig, payBookingWithWallet, receiveRazorpayWebhook, retryBookingPayment, startBookingPayment, verifyBookingPayment } from '../controllers/paymentController.js';
import { requireRole, verifyToken } from '../middleware/auth.js';

const router = express.Router();
router.post('/razorpay/webhook', receiveRazorpayWebhook);
router.get('/config', getPaymentConfig);
router.use(verifyToken, requireRole('USER'));
router.post('/bookings/:bookingId/wallet', payBookingWithWallet);
router.post('/bookings/:bookingId/demo', completeDemoPayment);
router.post('/bookings/:bookingId/order', startBookingPayment);
router.post('/bookings/:bookingId/retry', retryBookingPayment);
router.get('/bookings/:bookingId', getBookingPaymentStatus);
router.post('/bookings/:bookingId/verify', verifyBookingPayment);
export default router;
