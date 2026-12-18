import express from 'express';
import {
  changeConductorPassword,
  getAssignedTripPassengers,
  issueLocalTicket,
  listAssignedTrips,
  listLocalTickets,
  updateAssignedTripStatus,
} from '../controllers/conductorController.js';
import { reportTripCrowd } from '../controllers/featureController.js';
import { updateAssignedTripLocation } from '../controllers/trackingController.js';
import { requireRole, verifyToken } from '../middleware/auth.js';

const router = express.Router();
router.use(verifyToken, requireRole('CONDUCTOR'));
router.post('/change-password', changeConductorPassword);
router.get('/trips', listAssignedTrips);
router.get('/trips/:id/passengers', getAssignedTripPassengers);
router.patch('/trips/:id/status', updateAssignedTripStatus);
router.post('/trips/:id/location', updateAssignedTripLocation);
router.post('/trips/:id/crowd', reportTripCrowd);
router.get('/local-tickets', listLocalTickets);
router.post('/local-tickets', issueLocalTicket);

export default router;
