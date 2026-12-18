import { createHash, randomBytes } from 'node:crypto';
import { isValidRegistrationPassword } from './registrationPasswordPolicy.js';

export const RESET_TOKEN_TTL_MS = 30 * 60 * 1000;
export const hashResetToken = (token) => createHash('sha256').update(String(token)).digest('hex');
const httpError = (status, message) => Object.assign(new Error(message), { status });

// store: findActiveUserByEmail(email), saveResetToken(userId, hash, expiresAt),
//        findUserByResetHash(hash, now), setPassword(userId, passwordHash)
export const createPasswordResetService = (store, { hashPassword, now = () => new Date(), makeToken = () => randomBytes(32).toString('hex') }) => ({
  // Always resolves the same way so account existence is never revealed.
  async requestReset(email) {
    const normalized = String(email || '').trim().toLowerCase();
    if (!normalized.includes('@')) throw httpError(400, 'Please enter a valid email address.');
    const user = await store.findActiveUserByEmail(normalized);
    if (!user) return { token: null };
    const token = makeToken();
    await store.saveResetToken(user._id, hashResetToken(token), new Date(now().getTime() + RESET_TOKEN_TTL_MS));
    return { token, email: normalized };
  },
  async resetPassword(token, password) {
    if (typeof token !== 'string' || token.length < 20) throw httpError(400, 'This reset link is invalid or has expired.');
    if (!isValidRegistrationPassword(password)) throw httpError(400, 'Password must be at least 8 characters long.');
    const user = await store.findUserByResetHash(hashResetToken(token), now());
    if (!user) throw httpError(400, 'This reset link is invalid or has expired.');
    await store.setPassword(user._id, await hashPassword(password));
    return { ok: true };
  },
});
