import assert from 'node:assert/strict';
import { readPaymentOrderAmount, readServerBookingPrice } from './fareUtils.js';

const checks = [];
const check = (name, fn) => { fn(); checks.push(name); console.log(`PASS ${name}`); };

check('single-seat summary reads the backend quote and matches payment minor units', () => {
  const quote = { success: true, data: { baseFare: 125, seatCount: 1, totalAmount: 125, currency: 'INR' } };
  const summaryAmount = readServerBookingPrice(quote);
  assert.equal(summaryAmount, 125);
  assert.equal(readPaymentOrderAmount({ amount: 12500, currency: 'INR' }, summaryAmount), summaryAmount);
});

check('multiple-seat summary reads the backend total without adding client fees', () => {
  const summaryAmount = readServerBookingPrice({ totalAmount: 375, currency: 'INR', seatCount: 3 });
  assert.equal(summaryAmount, 375);
  assert.equal(readPaymentOrderAmount({ amount: 37500, currency: 'INR' }, summaryAmount), 375);
});

check('booking response and retry order preserve the same authoritative amount', () => {
  const bookingAmount = readServerBookingPrice({ totalAmount: 250, currency: 'INR' });
  assert.equal(readPaymentOrderAmount({ amount: 25000, currency: 'INR' }, bookingAmount), 250);
});

check('missing, malformed, non-INR and nonpositive server pricing is rejected', () => {
  for (const value of [undefined, null, {}, { totalAmount: '125', currency: 'INR' }, { totalAmount: NaN, currency: 'INR' }, { totalAmount: -1, currency: 'INR' }, { totalAmount: 125, currency: 'USD' }]) {
    assert.equal(readServerBookingPrice(value), null);
  }
});

check('missing or inconsistent payment order pricing is rejected', () => {
  assert.equal(readPaymentOrderAmount(null, 125), null);
  assert.equal(readPaymentOrderAmount({ amount: 12500, currency: 'USD' }, 125), null);
  assert.equal(readPaymentOrderAmount({ amount: 12501, currency: 'INR' }, 125), null);
  assert.equal(readPaymentOrderAmount({ amount: 12500, currency: 'INR' }, null), null);
});

console.log(`\n${checks.length}/${checks.length} Passenger pricing checks passed.`);
