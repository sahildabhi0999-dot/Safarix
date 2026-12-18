const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const PHONE_PATTERN = /^[0-9+()\-\s]{7,20}$/;
const text = (value) => (typeof value === 'string' ? value.trim() : '');

export const validateContactPayload = (body = {}) => {
  const data = { name: text(body.name), email: text(body.email).toLowerCase(), phone: text(body.phone), subject: text(body.subject), message: text(body.message) };
  if (data.name.length < 2 || data.name.length > 100) return { error: 'Please enter your name.' };
  if (!EMAIL_PATTERN.test(data.email) || data.email.length > 254) return { error: 'Please enter a valid email address.' };
  if (data.phone && !PHONE_PATTERN.test(data.phone)) return { error: 'Please enter a valid phone number.' };
  if (data.subject.length < 3 || data.subject.length > 150) return { error: 'Please enter a subject (3-150 characters).' };
  if (data.message.length < 10 || data.message.length > 2000) return { error: 'Message must be 10-2000 characters.' };
  return { data };
};
