import assert from 'node:assert/strict';
import { createRefundService } from './refundService.js';

const make = (overrides = {}) => {
  const state = { cancellation: { _id: 'c1', bookingId: 'b1', refundAmount: 450, refundStatus: 'PENDING' }, refunded: false, calls: [] };
  const store = {
    getCancellation: async () => state.cancellation,
    getPayment: async () => ({ paymentMethod: 'RAZORPAY', transactionId: 'pay_123' }),
    saveRefund: async (_id, changes) => { state.cancellation = { ...state.cancellation, ...changes }; return state.cancellation; },
    markPaymentRefunded: async () => { state.refunded = true; },
    ...overrides.store,
  };
  const provider = { configured: () => true, refundPayment: async (args) => { state.calls.push(args); return { id: 'rfnd_1' }; }, ...overrides.provider };
  return { state, service: createRefundService({ store, provider, now: () => new Date('2026-10-10') }) };
};

let n = 0; const ok = async (name, fn) => { await fn(); n += 1; console.log(`ok - ${name}`); };

await ok('successful provider refund is recorded and payment marked refunded', async () => {
  const { state, service } = make();
  const result = await service.process('c1');
  assert.equal(result.cancellation.refundStatus, 'PROCESSED');
  assert.equal(result.cancellation.providerRefundId, 'rfnd_1');
  assert.equal(state.calls[0].paymentId, 'pay_123');
  assert.equal(state.calls[0].amountInr, 450);
  assert.equal(state.refunded, true);
});
await ok('already processed refund is not sent again', async () => {
  const { state, service } = make();
  state.cancellation.refundStatus = 'PROCESSED';
  assert.equal((await service.process('c1')).alreadyProcessed, true);
  assert.equal(state.calls.length, 0);
});
await ok('provider failure marks FAILED and can be retried', async () => {
  let fail = true;
  const { state, service } = make({ provider: { refundPayment: async () => { if (fail) throw Object.assign(new Error('x'), { code: 'PROVIDER_UNAVAILABLE' }); return { id: 'rfnd_2' }; } } });
  await assert.rejects(service.process('c1'), { status: 502 });
  assert.equal(state.cancellation.refundStatus, 'FAILED');
  assert.equal(state.refunded, false);
  fail = false;
  assert.equal((await service.process('c1')).cancellation.refundStatus, 'PROCESSED');
});
await ok('non-provider payments and unconfigured provider are rejected', async () => {
  await assert.rejects(make({ store: { getPayment: async () => ({ paymentMethod: 'UPI', transactionId: 'x' }) } }).service.process('c1'), { status: 409 });
  await assert.rejects(make({ provider: { configured: () => false } }).service.process('c1'), { status: 503 });
});
await ok('zero-amount refund settles without calling the provider', async () => {
  const { state, service } = make();
  state.cancellation.refundAmount = 0;
  assert.equal((await service.process('c1')).cancellation.refundStatus, 'PROCESSED');
  assert.equal(state.calls.length, 0);
});
console.log(`${n}/5 passed`);
