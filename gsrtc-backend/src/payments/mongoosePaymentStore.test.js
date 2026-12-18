import assert from 'node:assert/strict';
import { createTicketForBooking } from './mongoosePaymentStore.js';

for (const busCategory of ['LOCAL', 'INTERCITY']) {
  const records = new Map();
  let inserts = 0;
  const BusModel = {
    findById: () => ({ select: () => ({ lean: async () => ({ busCategory }) }) }),
  };
  const TicketModel = {
    findOneAndUpdate: (filter, update) => ({
      lean: async () => {
        let record = records.get(filter.ticketNumber);
        if (!record) {
          record = { ...update.$setOnInsert, ...update.$set };
          records.set(filter.ticketNumber, record);
          inserts += 1;
        } else {
          Object.assign(record, update.$set);
        }
        return record;
      },
    }),
    findOne: (filter) => ({ lean: async () => filter.ticketNumber
      ? records.get(filter.ticketNumber) || null
      : [...records.values()].find((record) => String(record.bookingId) === String(filter.bookingId)) || null }),
  };
  const booking = {
    _id: `booking-${busCategory}`,
    pnr: `PNR-${busCategory}`,
    userId: 'user-1',
    busId: 'bus-1',
    routeId: 'route-1',
    boardingPoint: 'Origin',
    destination: 'Destination',
    totalAmount: 125,
  };

  const first = await createTicketForBooking(booking, { BusModel, TicketModel });
  const retry = await createTicketForBooking(booking, { BusModel, TicketModel });
  assert.equal(first.ticketCategory, busCategory);
  assert.equal(retry.ticketCategory, busCategory);
  assert.equal(first.ticketNumber, `T-${booking.pnr}`);
  assert.equal(retry.ticketNumber, first.ticketNumber);
  assert.equal(records.size, 1);
  assert.equal(inserts, 1);
}

const existing = { _id: 'ticket-existing', ticketNumber: 'T-OLD', bookingId: 'booking-conflict' };
await assert.rejects(createTicketForBooking({ _id: 'booking-conflict', pnr: 'NEW', busId: 'bus-1' }, {
  BusModel: { findById: () => ({ select: () => ({ lean: async () => ({ busCategory: 'LOCAL' }) }) }) },
  TicketModel: { findOne: () => ({ lean: async () => existing }) },
}), /TICKET_REFERENCE_CONFLICT/);

await assert.rejects(
  createTicketForBooking({ busId: 'missing' }, {
    BusModel: { findById: () => ({ select: () => ({ lean: async () => null }) }) },
    TicketModel: {},
  }),
  /TICKET_CATEGORY_UNAVAILABLE/,
);

console.log('4/4 ticket category, PNR idempotency, and duplicate-reference checks passed (mock persistence; no database).');
