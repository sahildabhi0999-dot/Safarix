import bcrypt from 'bcryptjs';
import { randomBytes } from 'node:crypto';
import { User, PassengerProfile, Conductor, EmergencyContact, Ticket } from '../models/index.js';
import { generateToken } from '../middleware/auth.js';
import { hasConductorUserRole } from '../utils/roleGuards.js';
import { isValidRegistrationPassword } from '../utils/registrationPasswordPolicy.js';
import { assertJwtSecretConfigured } from '../utils/jwtSecret.js';
import { sendInternalServerError } from '../middleware/httpSecurity.js';

const normalizeEmail = (email) => (email ?? '').trim().toLowerCase();
const normalizeMobile = (mobile) => (mobile ?? '').replace(/\D/g, '').slice(-10);
const DEFAULT_WALLET_BALANCE = 5000;
const serializeAuthUser = (user, profile, dobFallback = '') => ({
  id: user._id,
  fullName: profile?.fullName || '',
  email: user.email,
  mobile: user.mobile,
  dob: profile?.dob ? new Date(profile.dob).toISOString().split('T')[0] : dobFallback,
  gender: profile?.gender || '',
  role: user.role,
  walletBalance: Number(user.walletBalance ?? 0),
});
const dummyPasswordHash = bcrypt.hashSync(randomBytes(32).toString('base64'), 10);
const INVALID_CREDENTIALS = { success: false, message: 'Invalid credentials.' };

export const register = async (req, res) => {
  try {
    const { fullName, mobile, email, password, dob, gender } = req.body || {};

    if (!isValidRegistrationPassword(password)) {
      return res.status(400).json({
        success: false,
        field: 'password',
        message: 'Password must be at least 8 characters long.',
      });
    }

    if (!fullName || !mobile || !email) {
      return res.status(400).json({
        success: false,
        message: 'fullName, mobile, and email are required fields.',
      });
    }

    // Fail before account/profile writes if the signing configuration is not
    // usable. Startup checks are primary; this protects direct controller use.
    assertJwtSecretConfigured();

    const cleanEmail = normalizeEmail(email);
    const cleanMobile = normalizeMobile(mobile);

    const existingEmail = await User.findOne({ email: cleanEmail });
    const existingMobile = await User.findOne({ mobile: cleanMobile });

    const errors = {};
    if (existingEmail) errors.email = 'An account with this email already exists.';
    if (existingMobile) errors.mobile = 'An account with this mobile number already exists.';

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        errors,
        message: 'Duplicate registration details',
      });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const newUser = await User.create({
      email: cleanEmail,
      mobile: cleanMobile,
      passwordHash,
      role: 'USER',
      status: 'ACTIVE',
      walletBalance: DEFAULT_WALLET_BALANCE,
    });

    const newProfile = await PassengerProfile.create({
      userId: newUser._id,
      fullName: fullName.trim(),
      dob: dob ? new Date(dob) : undefined,
      gender: gender || '',
    });

    const token = generateToken({
      id: newUser._id,
      email: newUser.email,
      role: newUser.role,
    });

    return res.status(201).json({
      success: true,
      token,
      user: serializeAuthUser(newUser, newProfile, dob || ''),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'auth.register');
  }
};

export const login = async (req, res) => {
  try {
    const { identifier, password } = req.body;

    if (!identifier || !password) {
      return res.status(400).json({
        success: false,
        field: !identifier ? 'identifier' : 'password',
        message: 'Identifier and password are required.',
      });
    }

    assertJwtSecretConfigured();

    const id = identifier.trim();
    const isEmail = id.includes('@');
    const query = isEmail ? { email: normalizeEmail(id) } : { mobile: normalizeMobile(id) };

    const user = await User.findOne(query);
    if (!user) {
      await bcrypt.compare(password, dummyPasswordHash);
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch || user.status !== 'ACTIVE') {
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    const token = generateToken({
      id: user._id,
      email: user.email,
      role: user.role,
    });

    user.lastLoginAt = new Date();
    await user.save();

    const profile = await PassengerProfile.findOne({ userId: user._id });

    return res.status(200).json({
      success: true,
      token,
      user: serializeAuthUser(user, profile),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'auth.login');
  }
};

export const getMe = async (req, res) => {
  try {
    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User session expired or not found.',
      });
    }

    const profile = await PassengerProfile.findOne({ userId: user._id });

    return res.status(200).json({
      success: true,
      user: serializeAuthUser(user, profile),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'auth.me');
  }
};

export const updateProfile = async (req, res) => {
  try {
    const { fullName, mobile, email, dob, gender } = req.body;
    const user = await User.findById(req.user.id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    const cleanEmail = normalizeEmail(email || user.email);
    const cleanMobile = normalizeMobile(mobile || user.mobile);

    const existingEmail = await User.findOne({ email: cleanEmail, _id: { $ne: user._id } });
    const existingMobile = await User.findOne({ mobile: cleanMobile, _id: { $ne: user._id } });

    const errors = {};
    if (existingEmail) errors.email = 'An account with this email already exists.';
    if (existingMobile) errors.mobile = 'An account with this mobile number already exists.';

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({
        success: false,
        errors,
        message: 'Conflict with existing user records.',
      });
    }

    user.email = cleanEmail;
    user.mobile = cleanMobile;
    await user.save();

    let profile = await PassengerProfile.findOne({ userId: user._id });
    if (!profile) {
      profile = new PassengerProfile({ userId: user._id });
    }

    if (fullName) profile.fullName = fullName.trim();
    if (dob !== undefined) profile.dob = dob ? new Date(dob) : undefined;
    if (gender !== undefined) profile.gender = gender;
    await profile.save();

    return res.status(200).json({
      success: true,
      user: serializeAuthUser(user, profile),
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'auth.profile');
  }
};

export const conductorLogin = async (req, res) => {
  try {
    const { employeeId, password } = req.body;

    if (!employeeId || !password) {
      return res.status(400).json({
        success: false,
        field: !employeeId ? 'employeeId' : 'password',
        message: 'Employee ID and password are required.',
      });
    }

    assertJwtSecretConfigured();

    const cleanEmpId = (employeeId ?? '').trim().toUpperCase();
    const conductor = await Conductor.findOne({ employeeId: cleanEmpId });

    if (!conductor) {
      await bcrypt.compare(password, dummyPasswordHash);
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    const user = await User.findById(conductor.userId);
    if (!user) {
      await bcrypt.compare(password, dummyPasswordHash);
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    if (!hasConductorUserRole(user)) {
      await bcrypt.compare(password, dummyPasswordHash);
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    if (conductor.status !== 'ACTIVE' || user.status !== 'ACTIVE') {
      await bcrypt.compare(password, dummyPasswordHash);
      return res.status(401).json(INVALID_CREDENTIALS);
    }

    const isMatch = await bcrypt.compare(password, user.passwordHash);
    if (!isMatch) return res.status(401).json(INVALID_CREDENTIALS);

    const token = generateToken({
      id: user._id,
      conductorId: conductor._id,
      employeeId: conductor.employeeId,
      role: 'CONDUCTOR',
      conductorType: conductor.conductorType,
    });

    user.lastLoginAt = new Date();
    await user.save();

    return res.status(200).json({
      success: true,
      token,
      conductor: {
        id: conductor._id,
        employeeId: conductor.employeeId,
        fullName: conductor.fullName,
        phone: conductor.phone,
        conductorType: conductor.conductorType,
        assignedBusId: conductor.assignedBusId,
        status: conductor.status,
      },
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'auth.conductor-login');
  }
};

export const adminLogin = async (req, res) => {
  try {
    const { username, email, identifier, password } = req.body;
    const loginIdentifier = (username || email || identifier || '').trim();

    if (!loginIdentifier || !password) {
      return res.status(400).json({
        success: false,
        message: 'Admin username/email and password are required.',
      });
    }

    assertJwtSecretConfigured();

    const id = loginIdentifier.toLowerCase();
    const adminUser = await User.findOne({
      $or: [{ email: id }, { mobile: id }],
      role: 'ADMIN',
    });

    if (!adminUser) {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin credentials or account not found.',
      });
    }

    if (adminUser.status !== 'ACTIVE') {
      return res.status(403).json({ success: false, message: 'This administrator account is inactive.' });
    }

    const isMatch = await bcrypt.compare(password, adminUser.passwordHash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid admin credentials.',
      });
    }

    const token = generateToken({
      id: adminUser._id,
      email: adminUser.email,
      role: 'ADMIN',
    });

    adminUser.lastLoginAt = new Date();
    await adminUser.save();

    return res.status(200).json({
      success: true,
      token,
      user: {
        id: adminUser._id,
        email: adminUser.email,
        role: adminUser.role,
      },
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'auth.admin-login');
  }
};

// Emergency Contacts API
export const getEmergencyContacts = async (req, res) => {
  try {
    const contacts = await EmergencyContact.find({ userId: req.user.id }).sort({ createdAt: -1 });
    return res.status(200).json({
      success: true,
      data: contacts,
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'users.emergency-contacts.list');
  }
};

export const addEmergencyContact = async (req, res) => {
  try {
    const { contactName, relationship, phone } = req.body;
    if (typeof contactName !== 'string' || !contactName.trim() || typeof phone !== 'string' || !/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
      return res.status(400).json({
        success: false,
        message: 'A contact name and valid 10-digit phone number are required.',
      });
    }

    const contact = await EmergencyContact.create({
      userId: req.user.id,
      contactName: contactName.trim(),
      relationship: (relationship || '').trim(),
      phone: phone.replace(/\D/g, ''),
    });

    return res.status(201).json({
      success: true,
      data: contact,
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'users.emergency-contacts.create');
  }
};

export const updateEmergencyContact = async (req, res) => {
  try {
    const { id } = req.params;
    const { contactName, relationship, phone } = req.body;
    const update = {};

    if (contactName !== undefined) {
      if (typeof contactName !== 'string' || !contactName.trim()) {
        return res.status(400).json({ success: false, field: 'contactName', message: 'Contact name is required.' });
      }
      update.contactName = contactName.trim();
    }
    if (relationship !== undefined) {
      if (typeof relationship !== 'string') {
        return res.status(400).json({ success: false, field: 'relationship', message: 'Relationship must be text.' });
      }
      update.relationship = relationship.trim();
    }
    if (phone !== undefined) {
      if (typeof phone !== 'string' || !/^\d{10}$/.test(phone.replace(/\D/g, ''))) {
        return res.status(400).json({ success: false, field: 'phone', message: 'Enter a valid 10-digit phone number.' });
      }
      update.phone = phone.replace(/\D/g, '');
    }
    if (!Object.keys(update).length) {
      return res.status(400).json({ success: false, message: 'Provide at least one contact field to update.' });
    }

    const contact = await EmergencyContact.findOneAndUpdate(
      { _id: id, userId: req.user.id },
      { $set: update },
      { new: true, runValidators: true }
    );
    if (!contact) {
      return res.status(404).json({ success: false, message: 'Contact not found or unauthorized.' });
    }

    return res.status(200).json({ success: true, data: contact });
  } catch (error) {
    if (error.name === 'CastError') {
      return res.status(404).json({ success: false, message: 'Contact not found or unauthorized.' });
    }
    return sendInternalServerError(req, res, error, 'users.emergency-contacts.update');
  }
};

export const deleteEmergencyContact = async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await EmergencyContact.findOneAndDelete({ _id: id, userId: req.user.id });

    if (!deleted) {
      return res.status(404).json({
        success: false,
        message: 'Contact not found or unauthorized.',
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Emergency contact removed successfully.',
    });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'users.emergency-contacts.delete');
  }
};

export const getPassengerLocalTickets = async (req, res) => {
  try {
    const tickets = await Ticket.find({ userId: req.user.id, ticketCategory: 'LOCAL' })
      .populate('busId')
      .populate('routeId')
      .populate({ path: 'conductorId', select: 'employeeId' })
      .sort({ issuedAt: -1 })
      .lean();
    const data = tickets.map((ticket) => ({
      ticketId: ticket.ticketNumber,
      busId: String(ticket.busId?._id || ticket.busId),
      busNumber: ticket.busId?.busNumber || '',
      routeId: String(ticket.routeId?._id || ticket.routeId),
      routeName: ticket.routeId?.routeName || '',
      from: ticket.fromStop,
      to: ticket.toStop,
      fare: ticket.fare,
      issuedAt: ticket.issuedAt,
      conductorId: ticket.conductorId?.employeeId || '',
      userId: String(ticket.userId),
      status: ticket.status,
    }));
    return res.status(200).json({ success: true, count: data.length, data });
  } catch (error) {
    return sendInternalServerError(req, res, error, 'users.local-tickets');
  }
};
