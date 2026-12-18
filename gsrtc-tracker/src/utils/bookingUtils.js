// Legacy localStorage records remain readable for existing notification and
// conductor fallback helpers. New passenger bookings are written by the API.
export const BOOKINGS_KEY = "gsrtc_bookings";

export const BOOKING_STATUS = {
  CONFIRMED: "Confirmed",
  CANCELLED: "Cancelled",
};

export const BOOKING_PHASE = {
  UPCOMING: "upcoming",
  PAST: "past",
  CANCELLED: "cancelled",
};

function readBookings() {
  try {
    const list = JSON.parse(localStorage.getItem(BOOKINGS_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export const DATA_CHANGED_EVENT = "gsrtc-data-changed";

export function announceDataChanged() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(DATA_CHANGED_EVENT));
}

// The registration timestamp is a stable local session identifier used only
// by the legacy notification and conductor fallback helpers.
export function getBookingUserId(user) {
  return user?.createdAt ?? null;
}

export function getAllBookings() {
  return readBookings();
}

export function getUserBookings(user) {
  const userId = getBookingUserId(user);
  if (!userId) return [];
  return readBookings()
    .filter((booking) => booking.userId === userId)
    .sort((a, b) => (b.bookedAt ?? "").localeCompare(a.bookedAt ?? ""));
}

export function getBookingPhase(booking, now = new Date()) {
  if (booking.status === BOOKING_STATUS.CANCELLED) return BOOKING_PHASE.CANCELLED;
  const departure = new Date(`${booking.journeyDate}T${booking.departureTime}:00`);
  return departure >= now ? BOOKING_PHASE.UPCOMING : BOOKING_PHASE.PAST;
}
