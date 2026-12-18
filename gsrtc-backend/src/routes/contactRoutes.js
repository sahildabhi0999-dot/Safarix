import express from 'express';
import { submitContactMessage } from '../controllers/contactController.js';
import { createLoginRateLimiter } from '../middleware/loginRateLimit.js';

const router = express.Router();
// Public endpoint: limit submissions per IP (default 10 per 15 minutes).
router.post('/', createLoginRateLimiter(), submitContactMessage);
export default router;
