// Authentication and profile utilities for the GSRTC Unified API.

import { MOBILE_PATTERN, EMAIL_PATTERN } from "./passengerUtils.js";
import apiClient from "./apiClient.js";

export const MIN_PASSWORD_LENGTH = 8;
export const GENDER_OPTIONS = ["Male", "Female", "Other"];

const NAME_PATTERN = /^\p{L}[\p{L}\s.'-]*$/u;
const EARLIEST_DOB = "1900-01-01";

// YYYY-MM-DD in the user's local timezone — the format <input type="date"> uses.
export function todayISO() {
  return new Date().toLocaleDateString("en-CA");
}

export function validateRegistration({ fullName, mobile, email, password, confirmPassword, dob, gender }) {
  const errors = {};

  if (!fullName || !fullName.trim()) {
    errors.fullName = "Full name is required.";
  } else if (fullName.trim().length < 2 || !NAME_PATTERN.test(fullName.trim())) {
    errors.fullName = "Enter a valid name (letters and spaces only).";
  }

  if (!mobile || !mobile.trim()) {
    errors.mobile = "Mobile number is required.";
  } else if (!MOBILE_PATTERN.test(mobile.trim())) {
    errors.mobile = "Enter a valid 10-digit mobile number.";
  }

  if (!email || !email.trim()) {
    errors.email = "Email is required.";
  } else if (!EMAIL_PATTERN.test(email.trim())) {
    errors.email = "Enter a valid email address.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (!confirmPassword) {
    errors.confirmPassword = "Confirm your password.";
  } else if (confirmPassword !== password) {
    errors.confirmPassword = "Passwords do not match.";
  }

  // Optional fields — only validated when filled in.
  if (dob) {
    if (dob > todayISO()) {
      errors.dob = "Date of birth can't be in the future.";
    } else if (dob < EARLIEST_DOB) {
      errors.dob = "Enter a valid date of birth.";
    }
  }

  if (gender && !GENDER_OPTIONS.includes(gender)) {
    errors.gender = "Select a valid option.";
  }

  return errors;
}

export function validateProfile(values) {
  const placeholder = "x".repeat(MIN_PASSWORD_LENGTH);
  const { password, confirmPassword, ...errors } = validateRegistration({
    ...values,
    password: placeholder,
    confirmPassword: placeholder,
  });
  return errors;
}

export function validateLogin({ identifier, password }) {
  const errors = {};
  const id = (identifier ?? "").trim();

  if (!id) {
    errors.identifier = "Enter your email or mobile number.";
  } else if (id.includes("@") ? !EMAIL_PATTERN.test(id) : !MOBILE_PATTERN.test(id)) {
    errors.identifier = "Enter a valid email address or 10-digit mobile number.";
  }

  if (!password) {
    errors.password = "Password is required.";
  } else if (password.length < MIN_PASSWORD_LENGTH) {
    errors.password = `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  return errors;
}

const STRENGTH_LABELS = ["", "Weak", "Fair", "Good", "Strong"];

export function getPasswordStrength(password) {
  if (!password) return { score: 0, label: "" };

  const checks = [
    password.length >= MIN_PASSWORD_LENGTH,
    /[a-z]/.test(password) && /[A-Z]/.test(password),
    /\d/.test(password),
    /[^A-Za-z0-9]/.test(password),
  ];
  let score = checks.filter(Boolean).length;
  if (password.length < MIN_PASSWORD_LENGTH) score = 1;
  score = Math.max(score, 1);

  return { score, label: STRENGTH_LABELS[score] };
}

// ---------------------------------------------------------------------------
// Authentication & Profile management
// ---------------------------------------------------------------------------

export const USERS_KEY = "gsrtc_users";
export const CURRENT_USER_KEY = "gsrtc_current_user";
export const TOKEN_KEY = "gsrtc_token";

export const AUTH_MESSAGES = {
  accountNotFound: "Account not found. Please register first.",
  incorrectPassword: "Incorrect password.",
  emailTaken: "An account with this email already exists.",
  mobileTaken: "An account with this mobile number already exists.",
  generic: "Something went wrong. Please try again.",
};

const normalizeEmail = (email) => (email ?? "").trim().toLowerCase();
const normalizeMobile = (mobile) => (mobile ?? "").replace(/\D/g, "");

export function getUsers() {
  try {
    const users = JSON.parse(localStorage.getItem(USERS_KEY));
    return Array.isArray(users) ? users : [];
  } catch {
    return [];
  }
}

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem(CURRENT_USER_KEY));
  } catch {
    return null;
  }
}

export function getAuthToken() {
  try {
    return localStorage.getItem(TOKEN_KEY) || null;
  } catch {
    return null;
  }
}

export function logoutUser() {
  localStorage.removeItem(CURRENT_USER_KEY);
  localStorage.removeItem(TOKEN_KEY);
}

export function randomSalt() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function hashPassword(password, salt) {
  const data = new TextEncoder().encode(`${salt}:${password}`);
  const digest = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Restore current user session using JWT token
export async function restoreCurrentUser() {
  const token = getAuthToken();
  if (!token) return getCurrentUser();

  try {
    const res = await apiClient.get("/auth/me");
    if (res && res.success && res.user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.user));
      return res.user;
    }
  } catch (err) {
    if (err.status === 401 || err.status === 404) {
      logoutUser();
      return null;
    }
  }
  return getCurrentUser();
}

// Returns { ok: true } or { ok: false, errors }.
export async function registerUser({ fullName, mobile, email, password, dob, gender }) {
  try {
    const res = await apiClient.post("/auth/register", {
      fullName: fullName.trim(),
      mobile: normalizeMobile(mobile),
      email: normalizeEmail(email),
      password,
      dob: dob || "",
      gender: gender || "",
    });

    if (res && res.success) {
      if (res.token) localStorage.setItem(TOKEN_KEY, res.token);
      return { ok: true };
    }
    return { ok: false, errors: { form: res?.message || AUTH_MESSAGES.generic } };
  } catch (err) {
    if (err.data?.errors) {
      return { ok: false, errors: err.data.errors };
    }
    return { ok: false, errors: { form: err.message || AUTH_MESSAGES.generic } };
  }
}

// Returns { ok: true, user } or { ok: false, field, message }
export async function loginUser({ identifier, password }) {
  try {
    const res = await apiClient.post("/auth/login", { identifier, password });
    if (res && res.success && res.user) {
      if (res.token) localStorage.setItem(TOKEN_KEY, res.token);
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.user));
      return { ok: true, user: res.user };
    }
    return { ok: false, field: "identifier", message: res?.message || AUTH_MESSAGES.generic };
  } catch (err) {
    return {
      ok: false,
      field: err.field || (err.status === 401 ? "password" : "identifier"),
      message: err.message || AUTH_MESSAGES.generic,
    };
  }
}

// Saves edited profile fields through the API.
export async function updateUserProfile(currentEmail, { fullName, mobile, email, dob, gender }) {
  try {
    const res = await apiClient.put("/users/profile", {
      fullName: fullName.trim(),
      mobile: normalizeMobile(mobile),
      email: normalizeEmail(email),
      dob: dob || "",
      gender: gender || "",
    });

    if (res && res.success && res.user) {
      localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(res.user));
      return { ok: true, user: res.user };
    }
    return { ok: false, errors: { form: res?.message || AUTH_MESSAGES.generic } };
  } catch (err) {
    if (err.data?.errors) {
      return { ok: false, errors: err.data.errors };
    }
    return { ok: false, errors: { form: err.message || AUTH_MESSAGES.generic } };
  }
}

// Emergency Contacts API operations
export async function getEmergencyContacts() {
  const res = await apiClient.get("/users/emergency-contacts");
  return res?.data || [];
}

export async function addEmergencyContact(contact) {
  return apiClient.post("/users/emergency-contacts", contact);
}

export async function updateEmergencyContact(id, contact) {
  return apiClient.put(`/users/emergency-contacts/${encodeURIComponent(id)}`, contact);
}

export async function deleteEmergencyContact(id) {
  return apiClient.delete(`/users/emergency-contacts/${id}`);
}

export async function getPassengerLocalTickets() {
  const response = await apiClient.get("/users/local-tickets");
  return Array.isArray(response?.data) ? response.data : [];
}
