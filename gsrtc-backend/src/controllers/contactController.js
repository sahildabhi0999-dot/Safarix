import mongoose from 'mongoose';
import { ContactMessage } from '../models/index.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';
import { validateContactPayload } from '../utils/contactValidation.js';

const fail = (res, status, message) => res.status(status).json({ success: false, message });

export const submitContactMessage = async (req, res) => {
  const { data, error } = validateContactPayload(req.body);
  if (error) return fail(res, 400, error);
  try {
    await ContactMessage.create(data);
    return res.status(201).json({ success: true, message: 'Thanks for reaching out. We will get back to you soon.' });
  } catch (err) { return sendInternalServerError(req, res, err, 'contact.submit'); }
};

export const listAdminContactMessages = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 50));
    const [rows, total] = await Promise.all([
      ContactMessage.find({}).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      ContactMessage.countDocuments({}),
    ]);
    return res.json({ success: true, data: rows, pagination: { page, limit, total } });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.contact.list'); }
};

export const updateAdminContactMessageStatus = async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id) || !['READ', 'RESOLVED'].includes(req.body?.status)) return fail(res, 400, 'Invalid message ID or status.');
  try {
    const row = await ContactMessage.findByIdAndUpdate(req.params.id, { $set: { status: req.body.status } }, { new: true }).lean();
    if (!row) return fail(res, 404, 'Message not found.');
    return res.json({ success: true, data: row });
  } catch (err) { return sendInternalServerError(req, res, err, 'admin.contact.update'); }
};
