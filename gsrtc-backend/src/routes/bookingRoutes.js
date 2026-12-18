import express from 'express';
import { cancelPassengerBooking, createLocalDemoPassengerBooking, getCancellationQuote, createPassengerBooking, getBookingConfig, getBookingPriceQuote, getPassengerBooking, getScheduleAvailability, listPassengerBookings } from '../controllers/bookingController.js';
import { requireRole, verifyToken } from '../middleware/auth.js';

const router = express.Router();
router.get('/schedules/:scheduleId/availability', getScheduleAvailability);
router.get('/config', getBookingConfig);
router.use(verifyToken, requireRole('USER'));
router.post('/quote', getBookingPriceQuote);
router.post('/local-demo', createLocalDemoPassengerBooking);
router.post('/', createPassengerBooking);
router.get('/mine', listPassengerBookings);
router.get('/:id/cancellation-quote', getCancellationQuote);
router.post('/:id/cancel', cancelPassengerBooking);
router.get('/:id', getPassengerBooking);
export default router;
