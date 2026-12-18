import express from 'express';
import { listLocalBusLocations } from '../controllers/trackingController.js';
import { getBusLiveStatus } from '../controllers/featureController.js';
import { getLocalNetwork } from '../controllers/metaController.js';
import { requireRole, verifyToken } from '../middleware/auth.js';

const router = express.Router();
router.get('/local-buses', listLocalBusLocations);
router.get('/local-network', getLocalNetwork);
// Intercity: a passenger can see live status only for a bus on one of their confirmed bookings.
router.get('/buses/:busId', verifyToken, requireRole('USER'), getBusLiveStatus);

export default router;
