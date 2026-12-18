import express from 'express';
import {
  listBuses,
  listBusTypes,
  getBusById,
  getBusSeatLayout,
  replaceBusSeatLayout,
  createBus,
  updateBus,
  deleteBus,
} from '../controllers/busController.js';
import { verifyToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

// Public / Passenger Bus list & details
router.get('/', listBuses);
router.get('/types', listBusTypes);
router.get('/:id', getBusById);
router.get('/:id/seats', verifyToken, requireRole('ADMIN'), getBusSeatLayout);

// Admin Protected CRUD
router.post('/', verifyToken, requireRole('ADMIN'), createBus);
router.put('/:id/seats', verifyToken, requireRole('ADMIN'), replaceBusSeatLayout);
router.put('/:id', verifyToken, requireRole('ADMIN'), updateBus);
router.delete('/:id', verifyToken, requireRole('ADMIN'), deleteBus);

export default router;
