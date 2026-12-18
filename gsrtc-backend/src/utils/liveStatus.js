export const LIVE_WINDOW_MS = 2 * 60 * 1000;
export const STALE_WINDOW_MS = 10 * 60 * 1000;

export const locationFreshness = (timestamp, now = new Date()) => {
  if (!timestamp) return 'UNAVAILABLE';
  const age = now.getTime() - new Date(timestamp).getTime();
  if (Number.isNaN(age)) return 'UNAVAILABLE';
  if (age <= LIVE_WINDOW_MS) return 'LIVE';
  if (age <= STALE_WINDOW_MS) return 'DELAYED_SIGNAL';
  return 'OFFLINE';
};
