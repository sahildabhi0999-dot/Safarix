import express from 'express';
import {
  listSchedules,
  getScheduleById,
  createSchedule,
  updateSchedule,
  deleteSchedule,
} from '../controllers/scheduleController.js';
import { verifyToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.get('/', listSchedules);
router.get('/:id', getScheduleById);

// Admin Protected CRUD
router.post('/', verifyToken, requireRole('ADMIN'), createSchedule);
router.put('/:id', verifyToken, requireRole('ADMIN'), updateSchedule);
router.delete('/:id', verifyToken, requireRole('ADMIN'), deleteSchedule);

export default router;
