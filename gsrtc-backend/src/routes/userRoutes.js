import express from 'express';
import {
  updateProfile,
  getEmergencyContacts,
  addEmergencyContact,
  updateEmergencyContact,
  deleteEmergencyContact,
  getPassengerLocalTickets,
} from '../controllers/authController.js';
import { listMyNotifications, markAllMyNotificationsRead, markMyNotificationRead, submitGroupRequest, submitSos } from '../controllers/featureController.js';
import { requireRole, verifyToken } from '../middleware/auth.js';

const router = express.Router();

router.use(verifyToken, requireRole('USER'));
router.put('/profile', updateProfile);
router.get('/emergency-contacts', getEmergencyContacts);
router.post('/emergency-contacts', addEmergencyContact);
router.put('/emergency-contacts/:id', updateEmergencyContact);
router.delete('/emergency-contacts/:id', deleteEmergencyContact);
router.get('/local-tickets', getPassengerLocalTickets);
router.post('/sos', submitSos);
router.get('/notifications', listMyNotifications);
router.post('/notifications/read-all', markAllMyNotificationsRead);
router.patch('/notifications/:id/read', markMyNotificationRead);
router.post('/group-requests', submitGroupRequest);

export default router;
