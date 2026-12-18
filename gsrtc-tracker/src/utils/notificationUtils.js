// In-app passenger notifications for upcoming bookings (frontend-only demo).
//
// There is NO push/email/SMS and no background job: reminders are evaluated
// when the passenger uses the app (see hooks/useNotifications.js), from the
// bookings in gsrtc_bookings. This file is the only place that knows
// notifications live in localStorage. A backend notification service would
// replace syncReminders() (it would create them server-side) and the
// read/write functions here; the UI only uses the exported functions.
//
// Notification record (stored under gsrtc_notifications):
//   {
//     id,            // "NTF-<pnr>-<type>" — stable: booking + reminder type
//     userId,        // owner (same id bookings use — getBookingUserId())
//     bookingId,     // the booking's PNR
//     type,          // "24h" | "today" | "2h"
//     message,
//     createdAt, read, readAt,
//     // snapshot of the ticket at creation, so the card stands on its own
//     busId, busNumber, from, to, journeyDate, departureTime, seats
//   }
// Whether a reminder is still relevant is NOT stored — it is derived from the
// live booking (Confirmed and not yet departed), so cancelling a booking
// hides its reminders immediately.

import {
  BOOKING_PHASE,
  announceDataChanged,
  getBookingPhase,
  getBookingUserId,
  getUserBookings,
} from "./bookingUtils.js";

export const NOTIFICATIONS_KEY = "gsrtc_notifications";

export const REMINDER_TYPE = {
  DAY_BEFORE: "24h",
  TODAY: "today",
  TWO_HOURS: "2h",
};

const HOUR_MS = 60 * 60 * 1000;

function readNotifications() {
  try {
    const list = JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function writeNotifications(list) {
  localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify(list));
}

// "YYYY-MM-DD" in local time (same format as booking.journeyDate).
const dateKey = (d) => d.toLocaleDateString("en-CA");

// "05 Oct 2026" and "08:30 AM" — for notification cards.
export function formatNotificationDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export function formatNotificationTime(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return new Date(2000, 0, 1, h, m).toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  });
}

// Which reminder (if any) is due for this booking right now. Only the
// reminder that fits the current time window is returned — earlier windows
// that were missed are not back-filled, so nobody gets a stale "tomorrow"
// notice for a bus leaving in an hour. Windows never overlap:
//   <= 2h to go                          -> "2h"
//   > 2h, departs today                  -> "today"
//   > 2h, <= 24h, departs tomorrow       -> "24h"
// Cancelled, departed or far-off bookings return null.
export function getDueReminderType(booking, now = new Date()) {
  if (getBookingPhase(booking, now) !== BOOKING_PHASE.UPCOMING) return null;

  const departure = new Date(`${booking.journeyDate}T${booking.departureTime}:00`);
  const msToGo = departure - now;

  if (msToGo <= 2 * HOUR_MS) return REMINDER_TYPE.TWO_HOURS;
  if (booking.journeyDate === dateKey(now)) return REMINDER_TYPE.TODAY;
  if (msToGo <= 24 * HOUR_MS) return REMINDER_TYPE.DAY_BEFORE;
  return null;
}

function buildMessage(type, booking) {
  switch (type) {
    case REMINDER_TYPE.DAY_BEFORE:
      return `Your ${booking.busId} bus is scheduled tomorrow.`;
    case REMINDER_TYPE.TWO_HOURS:
      return `Your ${booking.busId} bus departs in 2 hours.`;
    default:
      return `Your ${booking.busId} bus departs today at ${formatNotificationTime(booking.departureTime)}.`;
  }
}

export const getNotificationId = (pnr, type) => `NTF-${pnr}-${type}`;

// Creates any due reminders this passenger doesn't have yet. Safe to call as
// often as you like: identity is booking + type, so an existing reminder is
// never created twice. Returns how many were created.
export function syncReminders(user, now = new Date()) {
  const userId = getBookingUserId(user);
  if (!userId) return 0;

  const existing = readNotifications();
  const known = new Set(existing.map((n) => n.id));
  const created = [];

  getUserBookings(user).forEach((booking) => {
    const type = getDueReminderType(booking, now);
    if (!type) return;
    const id = getNotificationId(booking.pnr, type);
    if (known.has(id)) return;
    known.add(id);
    created.push({
      id,
      userId,
      bookingId: booking.pnr,
      type,
      message: buildMessage(type, booking),
      createdAt: now.toISOString(),
      read: false,
      readAt: null,
      busId: booking.busId,
      busNumber: booking.busNumber,
      from: booking.from,
      to: booking.to,
      journeyDate: booking.journeyDate,
      departureTime: booking.departureTime,
      seats: [...booking.seats],
    });
  });

  if (created.length > 0) writeNotifications([...existing, ...created]);
  return created.length;
}

// This passenger's notifications that are still active (booking Confirmed and
// not yet departed), newest first. Never includes another passenger's.
export function getUserNotifications(user, now = new Date()) {
  const userId = getBookingUserId(user);
  if (!userId) return [];

  const active = new Set(
    getUserBookings(user)
      .filter((b) => getBookingPhase(b, now) === BOOKING_PHASE.UPCOMING)
      .map((b) => b.pnr)
  );

  return readNotifications()
    .filter((n) => n.userId === userId && active.has(n.bookingId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function getUnreadCount(user, now = new Date()) {
  return getUserNotifications(user, now).filter((n) => !n.read).length;
}

// Only the owner can mark their own notifications read.
export function markAsRead(id, user) {
  const userId = getBookingUserId(user);
  if (!userId) return false;
  const list = readNotifications();
  let changed = false;
  const next = list.map((n) => {
    if (n.id !== id || n.userId !== userId || n.read) return n;
    changed = true;
    return { ...n, read: true, readAt: new Date().toISOString() };
  });
  if (changed) {
    writeNotifications(next);
    announceDataChanged();
  }
  return changed;
}

export function markAllAsRead(user) {
  const userId = getBookingUserId(user);
  if (!userId) return 0;
  let count = 0;
  const readAt = new Date().toISOString();
  const next = readNotifications().map((n) => {
    if (n.userId !== userId || n.read) return n;
    count += 1;
    return { ...n, read: true, readAt };
  });
  if (count > 0) {
    writeNotifications(next);
    announceDataChanged();
  }
  return count;
}
