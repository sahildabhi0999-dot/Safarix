// Validates a single passenger's form data. Returns an { field: message }
// object — empty object means valid. Mirrors validateSearch()'s shape in
// searchUtils.js so the two validation patterns in this app stay consistent.

export const MOBILE_PATTERN = /^[6-9]\d{9}$/; // Indian mobile numbers: 10 digits, starts 6-9
export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validatePassenger({ fullName, age, gender, mobile, email }) {
  const errors = {};

  if (!fullName || !fullName.trim()) {
    errors.fullName = "Full name is required.";
  }

  const ageNum = Number(age);
  if (!String(age ?? "").trim()) {
    errors.age = "Age is required.";
  } else if (!Number.isInteger(ageNum) || ageNum < 1 || ageNum > 120) {
    errors.age = "Enter a valid age (1–120).";
  }

  if (!gender) {
    errors.gender = "Select a gender.";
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

  return errors;
}

export function isPassengerValid(passenger) {
  return Object.keys(validatePassenger(passenger)).length === 0;
}
