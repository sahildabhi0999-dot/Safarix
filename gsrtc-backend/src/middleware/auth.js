import jwt from 'jsonwebtoken';
import { User } from '../models/User.js';
import { getJwtSecret } from '../utils/jwtSecret.js';
import { isActiveUserWithRole } from '../utils/roleGuards.js';

export const generateToken = (payload, expiresIn = process.env.JWT_EXPIRES_IN || '7d') => {
  return jwt.sign(payload, getJwtSecret(), { expiresIn });
};

export const createVerifyToken = ({
  findUserById = (id) => User.findById(id).select('role status').lean(),
  secretProvider = getJwtSecret,
} = {}) => async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({
      success: false,
      message: 'Access denied. No authentication token provided.',
    });
  }

  const token = authHeader.split(' ')[1];
  let secret;
  try {
    secret = secretProvider();
  } catch {
    return res.status(503).json({
      success: false,
      message: 'Authentication is temporarily unavailable.',
    });
  }

  let decoded;
  try {
    decoded = jwt.verify(token, secret);
  } catch {
    return res.status(401).json({
      success: false,
      message: 'Invalid or expired authentication token.',
    });
  }

  if (!decoded || typeof decoded !== 'object' || !decoded.id || typeof decoded.role !== 'string') {
    return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
  }

  try {
    const user = await findUserById(decoded.id);
    if (!isActiveUserWithRole(user, decoded.role)) {
      return res.status(401).json({ success: false, message: 'Invalid or expired authentication token.' });
    }
    req.user = decoded;
    return next();
  } catch {
    return res.status(503).json({
      success: false,
      message: 'Authentication is temporarily unavailable.',
    });
  }
};

export const verifyToken = createVerifyToken();

export const requireRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: required role [${allowedRoles.join(', ')}] not matched by user role [${req.user?.role}]`,
      });
    }
    next();
  };
};
