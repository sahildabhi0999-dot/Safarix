import express from 'express';
import {
  listRoutes,
  getRouteById,
  createRoute,
  updateRoute,
  deleteRoute,
} from '../controllers/routeController.js';
import { verifyToken, requireRole } from '../middleware/auth.js';

const router = express.Router();

router.get('/', listRoutes);
router.get('/:id', getRouteById);

// Admin Protected CRUD
router.post('/', verifyToken, requireRole('ADMIN'), createRoute);
router.put('/:id', verifyToken, requireRole('ADMIN'), updateRoute);
router.delete('/:id', verifyToken, requireRole('ADMIN'), deleteRoute);

export default router;
