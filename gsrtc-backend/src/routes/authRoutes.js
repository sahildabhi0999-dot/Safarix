import express from 'express';
import {
  register,
  login,
  getMe,
  updateProfile,
  conductorLogin,
  adminLogin,
} from '../controllers/authController.js';
import { forgotPassword, resetPassword } from '../controllers/featureController.js';
import { verifyToken } from '../middleware/auth.js';
import { createLoginRateLimiter, loginRateLimit } from '../middleware/loginRateLimit.js';

const router = express.Router();

// Passenger Auth
router.post('/register', register);
router.post('/login', loginRateLimit, login);
const resetRateLimit = createLoginRateLimiter();
router.post('/forgot-password', resetRateLimit, forgotPassword);
router.post('/reset-password', resetRateLimit, resetPassword);
router.get('/me', verifyToken, getMe);
router.put('/profile', verifyToken, updateProfile);

// Conductor Auth (Intercity & Local)
router.post('/conductor/login', loginRateLimit, conductorLogin);

// Admin Auth
router.post('/admin/login', loginRateLimit, adminLogin);

export default router;
