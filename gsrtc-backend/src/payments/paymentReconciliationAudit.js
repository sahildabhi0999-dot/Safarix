import { validateLocalMongoUri } from '../utils/adminBootstrap.js';

const EXPECTED_DATABASE = 'gsrtc_tracker';
const EXPECTED_PORT = 27017;
const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1']);
const CAPTURED_ATTEMPT_STATUSES = new Set(['CAPTURED', 'CONFIRMED']);
const CAPTURED_ATTEMPT_OUTCOMES = new Set(['CAPTURED']);

export class PaymentAuditSafetyError extends Error {
  constructor(message) {
    super(message);
    this.name = 'PaymentAuditSafetyError';
  }
}

/** Resolve a single local target. This intentionally refuses a simultaneous Atlas URI. */
export function resolvePaymentAuditTarget(env = process.env) {
  const localModeByFlag = env.USE_LOCAL_DB === 'true';
  const localModeByTarget = env.MONGODB_TARGET === 'local';
  if (!(localModeByFlag || localModeByTarget)) {
    throw new PaymentAuditSafetyError('Explicit local MongoDB mode is required.');
  }
  if ((localModeByFlag && env.MONGODB_TARGET && !localModeByTarget)
    || (localModeByTarget && env.USE_LOCAL_DB && !localModeByFlag)) {
    throw new PaymentAuditSafetyError('Conflicting MongoDB mode flags; local database target is ambiguous.');
  }

  // Match connectDB: in explicit local mode only LOCAL_MONGODB_URI (or the
  // fixed loopback default) is used. MONGODB_URI is never read or connected.
  const uri = env.LOCAL_MONGODB_URI || 'mongodb://127.0.0.1:27017/gsrtc_tracker';
  let parsedTarget;
  try {
    parsedTarget = validateLocalMongoUri(uri);
    const parsedUri = new URL(uri);
    if (parsedUri.search || parsedTarget.port !== EXPECTED_PORT) throw new Error('unsafe local options');
  } catch {
    throw new PaymentAuditSafetyError('MongoDB target must be one loopback host on port 27017 and database gsrtc_tracker, without URI options.');
  }
  if (parsedTarget.databaseName !== EXPECTED_DATABASE || !LOOPBACK_HOSTS.has(parsedTarget.hostname) || parsedTarget.port !== EXPECTED_PORT) {
    throw new PaymentAuditSafetyError('MongoDB target must be one loopback host on port 27017 and database gsrtc_tracker.');
  }
  return { uri, expectedDatabase: EXPECTED_DATABASE, expectedPort: EXPECTED_PORT };
}

function hostFromAddress(address) {
  const value = String(address || '').toLowerCase();
  if (value.startsWith('[')) {
    const end = value.indexOf(']');
    return end > 0 ? value.slice(1, end) : '';
  }
  const separator = value.lastIndexOf(':');
  return separator > -1 ? value.slice(0, separator) : value;
}

/** Verify both the selected database and the actual connected server topology. */
export function assertSafePaymentAuditConnection(connection) {
  if (connection?.name !== EXPECTED_DATABASE) {
    throw new PaymentAuditSafetyError('Connected MongoDB database is not gsrtc_tracker.');
  }
  const configuredHost = String(connection?.host || '').replace(/^\[|\]$/g, '').toLowerCase();
  if (!LOOPBACK_HOSTS.has(configuredHost)) {
    throw new PaymentAuditSafetyError('Connected MongoDB host is not loopback.');
  }
  const addresses = [...(connection?.client?.topology?.description?.servers?.keys?.() || [])];
  if (addresses.length !== 1 || !LOOPBACK_HOSTS.has(hostFromAddress(addresses[0]))) {
    throw new PaymentAuditSafetyError('Actual MongoDB topology is not a single loopback server.');
  }
  return { host: configuredHost, database: EXPECTED_DATABASE };
}

const id = (value) => value == null ? '' : String(value?._id || value);
const isPaidPayment = (payment) => payment.status === 'PAID';
const isRazorpayPaid = (payment) => isPaidPayment(payment) && payment.paymentMethod === 'RAZORPAY';
const isCapturedAttempt = (attempt) => CAPTURED_ATTEMPT_STATUSES.has(attempt.status)
  || CAPTURED_ATTEMPT_OUTCOMES.has(attempt.outcome)
  || Boolean(attempt.providerPaymentId || attempt.capturedAt);
const eligibleTicket = (ticket, booking) => Boolean(
  ticket
  && typeof ticket.ticketNumber === 'string'
  && ticket.ticketNumber.trim()
  && ticket.ticketNumber === `T-${booking.pnr}`
  && ['LOCAL', 'INTERCITY'].includes(ticket.ticketCategory)
  && ['ISSUED', 'USED'].includes(ticket.status),
);

function addFinding(findings, category, reason, fields = {}) {
  findings.push({ category, reason, ...fields });
}

/** Pure audit logic. Inputs are projected records; output contains only record IDs and state reasons. */
export function auditPaymentRecords({ payments = [], attempts = [], bookings = [], tickets = [], webhookEvents = [] }) {
  const bookingById = new Map(bookings.map((row) => [id(row._id), row]));
  const paymentsByBooking = new Map();
  const attemptsByBooking = new Map();
  const ticketsByBooking = new Map();
  const findings = [];
  const append = (map, key, row) => {
    if (!key) return;
    const group = map.get(key) || [];
    group.push(row);
    map.set(key, group);
  };

  for (const payment of payments) {
    if (isPaidPayment(payment)) append(paymentsByBooking, id(payment.bookingId) || `__orphan__:payment:${id(payment._id)}`, payment);
  }
  for (const attempt of attempts) {
    if (isCapturedAttempt(attempt)) append(attemptsByBooking, id(attempt.bookingId) || `__orphan__:attempt:${id(attempt._id)}`, attempt);
  }
  for (const ticket of tickets) append(ticketsByBooking, id(ticket.bookingId), ticket);

  const candidateBookingIds = new Set([...paymentsByBooking.keys(), ...attemptsByBooking.keys()]);
  for (const bookingId of candidateBookingIds) {
    const booking = bookingById.get(bookingId);
    const paid = paymentsByBooking.get(bookingId) || [];
    const captured = attemptsByBooking.get(bookingId) || [];
    const bookingField = bookingId && !bookingId.startsWith('__orphan__:') ? { bookingId } : {};
    const paymentIds = paid.map((row) => id(row._id)).filter(Boolean);
    const attemptIds = captured.map((row) => id(row._id)).filter(Boolean);

    if (!booking) {
      addFinding(findings, 'CAPTURED_OR_PAID_PAYMENT_BOOKING_MISSING', 'No booking document is linked to this captured attempt or paid payment.', { ...bookingField, paymentIds, attemptIds });
      continue;
    }
    if (booking.status !== 'CONFIRMED') {
      addFinding(findings, 'CAPTURED_OR_PAID_BOOKING_NOT_CONFIRMED', `Booking state is ${booking.status || 'MISSING_STATE'}; captured/paid value must not be treated as a ticket.`, { bookingId, paymentIds, attemptIds });
    }

    if (paid.length > 1) {
      addFinding(findings, 'MULTIPLE_PAID_PAYMENT_RECORDS', 'More than one PAID payment record is linked to a single booking.', { bookingId, paymentIds });
    }
    if (captured.length > 1) {
      addFinding(findings, 'MULTIPLE_CAPTURED_ATTEMPTS', 'More than one captured/confirmed payment attempt is linked to a booking despite the intended one-attempt constraint.', { bookingId, attemptIds });
    }

    const bookingPayments = paid.filter((row) => id(row.bookingId) === bookingId);
    const razorpayPayments = bookingPayments.filter(isRazorpayPaid);
    const bookingAttempts = captured.filter((row) => id(row.bookingId) === bookingId);
    for (const payment of razorpayPayments) {
      const matchingAttempt = bookingAttempts.some((attempt) => (
        !attempt.providerPaymentId || payment.transactionId === `RAZORPAY_${attempt.providerPaymentId}`
      ));
      if (!matchingAttempt) {
        addFinding(findings, 'RAZORPAY_PAID_PAYMENT_WITHOUT_CAPTURED_ATTEMPT', 'A PAID Razorpay payment has no matching captured payment attempt.', { bookingId, paymentIds: [id(payment._id)].filter(Boolean) });
      }
    }
    for (const attempt of bookingAttempts) {
      if (!attempt.providerPaymentId || !attempt.capturedAt) {
        addFinding(findings, 'CAPTURED_ATTEMPT_METADATA_INCOMPLETE', 'Captured attempt is missing its provider payment reference or captured timestamp.', { bookingId, attemptIds: [id(attempt._id)].filter(Boolean) });
      }
      const matchingPayment = razorpayPayments.some((payment) => (
        attempt.providerPaymentId ? payment.transactionId === `RAZORPAY_${attempt.providerPaymentId}` : true
      ));
      if (!matchingPayment) {
        addFinding(findings, 'CAPTURED_ATTEMPT_WITHOUT_PAID_PAYMENT_RECORD', 'Captured attempt has no matching PAID Razorpay payment record; capture persistence may be incomplete.', { bookingId, attemptIds: [id(attempt._id)].filter(Boolean) });
      }
    }

    if (booking.status === 'CONFIRMED') {
      const bookingTickets = ticketsByBooking.get(bookingId) || [];
      if (bookingTickets.length === 0) {
        addFinding(findings, 'CONFIRMED_PAYMENT_BOOKING_TICKET_MISSING', 'Confirmed booking with captured/paid value has no ticket record.', { bookingId, paymentIds, attemptIds });
      } else if (!bookingTickets.some((ticket) => eligibleTicket(ticket, booking))) {
        addFinding(findings, 'CONFIRMED_PAYMENT_BOOKING_TICKET_INCOMPLETE', 'Ticket record is missing the expected ticket reference or is not an eligible issued intercity ticket.', { bookingId, ticketIds: bookingTickets.map((row) => id(row._id)).filter(Boolean), paymentIds, attemptIds });
      }
      if (bookingTickets.length > 1) {
        addFinding(findings, 'MULTIPLE_TICKETS_FOR_BOOKING', 'More than one ticket document is linked to a single booking.', { bookingId, ticketIds: bookingTickets.map((row) => id(row._id)).filter(Boolean) });
      }
    } else {
      const bookingTickets = ticketsByBooking.get(bookingId) || [];
      if (bookingTickets.length > 0) {
        addFinding(findings, 'NONCONFIRMED_BOOKING_HAS_TICKET', 'A ticket record exists although its booking is not CONFIRMED; visibility must remain gated.', { bookingId, ticketIds: bookingTickets.map((row) => id(row._id)).filter(Boolean), paymentIds, attemptIds });
      }
    }
  }

  const eventGroups = new Map();
  for (const event of webhookEvents) {
    const eventKey = `${event.provider || ''}:${event.eventId || ''}`;
    const group = eventGroups.get(eventKey) || [];
    group.push(event);
    eventGroups.set(eventKey, group);
    if (['RECEIVED', 'RETRY'].includes(event.state)) {
      addFinding(findings, 'WEBHOOK_EVENT_UNFINISHED', `Webhook event is still ${event.state}; inspect its safe error state before sandbox testing.`, { webhookEventIds: [id(event._id)].filter(Boolean) });
    }
  }
  for (const group of eventGroups.values()) {
    if (group.length > 1) {
      addFinding(findings, 'DUPLICATE_WEBHOOK_EVENT_RECORDS', 'The same provider event ID appears in multiple event documents despite the intended unique index.', { webhookEventIds: group.map((row) => id(row._id)).filter(Boolean) });
    }
  }

  const byCategory = {};
  for (const finding of findings) byCategory[finding.category] = (byCategory[finding.category] || 0) + 1;
  return {
    dryRun: true,
    scanned: {
      paidPayments: payments.filter(isPaidPayment).length,
      capturedAttempts: attempts.filter(isCapturedAttempt).length,
      bookings: bookings.length,
      tickets: tickets.length,
      unfinishedWebhookEvents: webhookEvents.filter((row) => ['RECEIVED', 'RETRY'].includes(row.state)).length,
    },
    summary: { findingCount: findings.length, byCategory },
    findings,
  };
}
