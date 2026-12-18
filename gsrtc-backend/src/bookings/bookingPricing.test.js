import assert from 'node:assert/strict';
import { calculateBookingPrice } from './bookingPricing.js';
import { getBookingPriceQuote } from '../controllers/bookingController.js';
import { Schedule } from '../models/index.js';

const checks = [];
const check = (name, fn) => { fn(); checks.push(name); console.log(`PASS ${name}`); };

check('single-seat booking quote returns the schedule fare in INR minor units', () => {
  assert.deepEqual(calculateBookingPrice(125, 1), { baseFare: 125, seatCount: 1, amountMinor: 12500, totalAmount: 125, currency: 'INR' });
});

check('multiple-seat booking quote multiplies only the server schedule fare', () => {
  assert.deepEqual(calculateBookingPrice(125, 3), { baseFare: 125, seatCount: 3, amountMinor: 37500, totalAmount: 375, currency: 'INR' });
});

check('fractional schedule fares are normalized to the same paise amount used by payment orders', () => {
  assert.deepEqual(calculateBookingPrice(12.345, 2), { baseFare: 12.345, seatCount: 2, amountMinor: 2469, totalAmount: 24.69, currency: 'INR' });
});

check('missing, malformed, nonpositive schedule fare and invalid seat counts are rejected', () => {
  for (const fare of [undefined, null, '', 'invalid', 0, -5, Infinity]) assert.equal(calculateBookingPrice(fare, 1), null);
  for (const count of [undefined, 0, -1, 1.5, 7]) assert.equal(calculateBookingPrice(125, count), null);
});

const originalFindById = Schedule.findById;
async function invokeQuote({ baseFare, seatCount = 1, schedule = true }) {
  Schedule.findById = () => ({ select: () => ({ lean: async () => schedule ? { _id: '000000000000000000000001', baseFare } : null }) });
  const response = { statusCode: 200, body: null, status(code) { this.statusCode = code; return this; }, json(body) { this.body = body; return this; } };
  await getBookingPriceQuote({ body: { scheduleId: '000000000000000000000001', seatCount } }, response);
  return response;
}

try {
  const singleQuote = await invokeQuote({ baseFare: 125, seatCount: 1 });
  const multipleQuote = await invokeQuote({ baseFare: 125, seatCount: 3 });
  check('price quote endpoint returns server totals for single and multiple seats', () => {
    assert.equal(singleQuote.body.data.totalAmount, 125);
    assert.equal(multipleQuote.body.data.totalAmount, 375);
    assert.equal(multipleQuote.body.data.currency, 'INR');
  });

  const malformedQuote = await invokeQuote({ baseFare: 'invalid' });
  const missingQuote = await invokeQuote({ baseFare: undefined });
  check('price quote endpoint rejects malformed or missing schedule pricing', () => {
    assert.equal(malformedQuote.statusCode, 409);
    assert.equal(missingQuote.statusCode, 409);
  });

  const invalidCount = await invokeQuote({ baseFare: 125, seatCount: 0 });
  const missingSchedule = await invokeQuote({ baseFare: 125, schedule: false });
  check('price quote endpoint rejects invalid seat counts and missing schedules', () => {
    assert.equal(invalidCount.statusCode, 400);
    assert.equal(missingSchedule.statusCode, 404);
  });
} finally {
  Schedule.findById = originalFindById;
}

console.log(`\n${checks.length}/${checks.length} backend booking-pricing checks passed (mock schedule reads only).`);
