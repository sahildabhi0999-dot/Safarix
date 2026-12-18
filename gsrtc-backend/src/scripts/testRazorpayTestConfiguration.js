import assert from 'node:assert/strict';
import { createRazorpayTestAdapter, isRazorpayTestConfigured, PaymentProviderError } from '../payments/razorpayScaffold.js';
import { createPaymentLifecycleService, PaymentLifecycleError } from '../payments/paymentLifecycleService.js';

const validSyntheticConfig = {
  RAZORPAY_MODE: 'test',
  RAZORPAY_KEY_ID: 'rzp_test_synthetic123',
  RAZORPAY_KEY_SECRET: 'synthetic-key-secret-only-for-unit-tests',
  RAZORPAY_WEBHOOK_SECRET: 'synthetic-webhook-secret-only-for-unit-tests',
};
const passed = [];
const check = async (label, callback) => {
  await callback();
  passed.push(label);
  console.log(`PASS ${label}`);
};

await check('accepts complete synthetic Test Mode credentials with documented key ID prefix', async () => {
  assert.equal(isRazorpayTestConfigured(validSyntheticConfig), true);
});

await check('rejects mode/key-ID conflicts and malformed or missing key IDs', async () => {
  for (const keyId of [undefined, '', 'rzp_test_', 'rzp_live_synthetic123', 'rzp_test_bad-id', ' rzp_test_synthetic123']) {
    const config = { ...validSyntheticConfig, RAZORPAY_KEY_ID: keyId };
    assert.equal(isRazorpayTestConfigured(config), false);
  }
  assert.equal(isRazorpayTestConfigured({ ...validSyntheticConfig, RAZORPAY_MODE: 'live' }), false);
  assert.equal(isRazorpayTestConfigured({ ...validSyntheticConfig, RAZORPAY_MODE: ' test' }), false);
});

await check('fails closed when key secret or webhook secret is missing or blank', async () => {
  for (const field of ['RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']) {
    for (const value of [undefined, '', '   ']) {
      assert.equal(isRazorpayTestConfigured({ ...validSyntheticConfig, [field]: value }), false);
    }
  }
});

await check('invalid configuration cannot make provider or payment lifecycle calls', async () => {
  let providerCalls = 0;
  let storeCalls = 0;
  const invalidConfigs = [
    { ...validSyntheticConfig, RAZORPAY_KEY_ID: 'rzp_live_synthetic123' },
    { ...validSyntheticConfig, RAZORPAY_KEY_ID: 'malformed' },
    { ...validSyntheticConfig, RAZORPAY_KEY_SECRET: '' },
    { ...validSyntheticConfig, RAZORPAY_WEBHOOK_SECRET: '' },
  ];
  for (const env of invalidConfigs) {
    const provider = createRazorpayTestAdapter({ env, fetchImpl: async () => { providerCalls += 1; throw new Error('fetch must not run'); } });
    assert.equal(provider.configured(), false);
    await assert.rejects(
      provider.createOrder({ amount: 50000, currency: 'INR', receipt: 'synthetic' }),
      (error) => error instanceof PaymentProviderError && error.code === 'PROVIDER_DISABLED',
    );
  }

  const provider = createRazorpayTestAdapter({ env: { ...validSyntheticConfig, RAZORPAY_MODE: 'live' }, fetchImpl: async () => { providerCalls += 1; } });
  const store = new Proxy({}, { get: () => async () => { storeCalls += 1; } });
  const lifecycle = createPaymentLifecycleService({ store, provider, env: validSyntheticConfig });
  await assert.rejects(
    lifecycle.start({ bookingId: 'booking_synthetic', userId: 'user_synthetic' }),
    (error) => error instanceof PaymentLifecycleError && error.code === 'PAYMENT_PROVIDER_TEST_MODE_DISABLED',
  );
  assert.equal(providerCalls, 0);
  assert.equal(storeCalls, 0);
});

await check('valid synthetic configuration preserves provider adapter behavior with a mocked fetch', async () => {
  let calls = 0;
  const provider = createRazorpayTestAdapter({
    env: validSyntheticConfig,
    fetchImpl: async (url, options) => {
      calls += 1;
      assert.equal(url, 'https://api.razorpay.com/v1/orders');
      assert.equal(options.method, 'POST');
      const body = JSON.parse(options.body);
      assert.equal(body.amount, 50000);
      assert.equal(body.currency, 'INR');
      return { ok: true, json: async () => ({ id: 'order_synthetic_mock', amount: body.amount, currency: body.currency }) };
    },
  });
  assert.equal(provider.configured(), true);
  const order = await provider.createOrder({ amount: 50000, currency: 'INR', receipt: 'synthetic' });
  assert.equal(order.id, 'order_synthetic_mock');
  assert.equal(calls, 1);
});

console.log(`\n${passed.length}/${passed.length} Razorpay configuration checks passed (synthetic values and mocked provider only; no external request or database).`);
