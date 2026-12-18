import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import {
  canTransitionPaymentLifecycle,
  isRazorpayTestConfigured,
  verifyCheckoutSignature,
  verifyWebhookSignature,
} from '../payments/razorpayScaffold.js';

const testSecret = 'phase8-only-synthetic-secret';
const sign = (value) => createHmac('sha256', testSecret).update(value).digest('hex');
const checks = [];
function check(name, fn) {
  fn();
  checks.push(name);
  console.log(`PASS ${name}`);
}

check('checkout HMAC accepts the exact server-held order/payment pair', () => {
  assert.equal(verifyCheckoutSignature({ orderId: 'order_test_123', paymentId: 'pay_test_456', signature: sign('order_test_123|pay_test_456'), secret: testSecret }), true);
  assert.equal(verifyCheckoutSignature({ orderId: 'order_test_other', paymentId: 'pay_test_456', signature: sign('order_test_123|pay_test_456'), secret: testSecret }), false);
  assert.equal(verifyCheckoutSignature({ orderId: 'order_test_123', paymentId: 'pay_test_456', signature: 'bad', secret: testSecret }), false);
});

check('webhook HMAC requires raw bytes and rejects altered payloads', () => {
  const raw = Buffer.from('{"event":"payment.captured","id":"evt_test_1"}');
  assert.equal(verifyWebhookSignature({ rawBody: raw, signature: sign(raw.toString()), secret: testSecret }), true);
  assert.equal(verifyWebhookSignature({ rawBody: Buffer.from(`${raw.toString()} `), signature: sign(raw.toString()), secret: testSecret }), false);
  assert.equal(verifyWebhookSignature({ rawBody: raw.toString(), signature: sign(raw.toString()), secret: testSecret }), false);
});

check('test integration is disabled unless mode and all server-only credentials are set', () => {
  assert.equal(isRazorpayTestConfigured({ RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_synthetic123', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'webhook' }), true);
  assert.equal(isRazorpayTestConfigured({ RAZORPAY_MODE: 'live', RAZORPAY_KEY_ID: 'rzp_test_synthetic123', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'webhook' }), false);
  assert.equal(isRazorpayTestConfigured({ RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_live_synthetic123', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'webhook' }), false);
  assert.equal(isRazorpayTestConfigured({ RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: 'webhook' }), false);
  assert.equal(isRazorpayTestConfigured({ RAZORPAY_MODE: 'test', RAZORPAY_KEY_ID: 'rzp_test_synthetic123', RAZORPAY_KEY_SECRET: 'secret', RAZORPAY_WEBHOOK_SECRET: '' }), false);
  assert.equal(isRazorpayTestConfigured({}), false);
});

check('lifecycle permits only forward verified transitions; failure/expiry cannot confirm', () => {
  assert.equal(canTransitionPaymentLifecycle('HOLD_PENDING', 'PAYMENT_INITIATED'), true);
  assert.equal(canTransitionPaymentLifecycle('PAYMENT_INITIATED', 'PAYMENT_VERIFIED'), true);
  assert.equal(canTransitionPaymentLifecycle('PAYMENT_VERIFIED', 'BOOKING_CONFIRMED'), true);
  assert.equal(canTransitionPaymentLifecycle('PAYMENT_INITIATED', 'BOOKING_CONFIRMED'), false);
  assert.equal(canTransitionPaymentLifecycle('PAYMENT_FAILED', 'BOOKING_CONFIRMED'), false);
  assert.equal(canTransitionPaymentLifecycle('HOLD_EXPIRED', 'BOOKING_CONFIRMED'), false);
  assert.equal(canTransitionPaymentLifecycle('BOOKING_CONFIRMED', 'PAYMENT_FAILED'), false);
});

console.log(`\n${checks.length}/${checks.length} Phase 8 scaffold checks passed (unit only; no API/provider/database access).`);
