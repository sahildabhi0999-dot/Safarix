import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * Phase 8 provider groundwork only. These helpers validate signatures; they do
 * not prove that a payment was captured and must never confirm a booking alone.
 */
export function isRazorpayTestConfigured(env = process.env) {
  const keyId = env.RAZORPAY_KEY_ID;
  const keySecret = env.RAZORPAY_KEY_SECRET;
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET;
  const isCleanNonEmptyString = (value) => typeof value === 'string' && value.length > 0 && value === value.trim();

  // Razorpay documents Test Mode key IDs with the `rzp_test_` prefix.
  // Keep the suffix unconstrained in length; only accept its documented
  // alphanumeric form. Live and malformed IDs fail closed in test mode.
  const isTestKeyId = isCleanNonEmptyString(keyId) && /^rzp_test_[A-Za-z0-9]+$/.test(keyId);

  return env.RAZORPAY_MODE === 'test'
    && isTestKeyId
    && isCleanNonEmptyString(keySecret)
    && isCleanNonEmptyString(webhookSecret);
}

export class PaymentProviderError extends Error {
  constructor(code, status = 502) {
    super(code);
    this.name = 'PaymentProviderError';
    this.code = code;
    this.status = status;
  }
}

/** Razorpay REST adapter. It is unavailable unless explicitly configured for test mode. */
export function createRazorpayTestAdapter({ env = process.env, fetchImpl = fetch } = {}) {
  const configured = () => isRazorpayTestConfigured(env);
  const request = async (path, options = {}) => {
    if (!configured()) throw new PaymentProviderError('PROVIDER_DISABLED', 503);
    const authorization = Buffer.from(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`).toString('base64');
    let response;
    try {
      response = await fetchImpl(`https://api.razorpay.com/v1${path}`, {
        ...options,
        headers: { Authorization: `Basic ${authorization}`, 'Content-Type': 'application/json', ...options.headers },
      });
    } catch {
      throw new PaymentProviderError('PROVIDER_UNAVAILABLE');
    }
    let body;
    try { body = await response.json(); } catch { throw new PaymentProviderError('INVALID_PROVIDER_RESPONSE'); }
    if (!response.ok) throw new PaymentProviderError('PROVIDER_REQUEST_REJECTED');
    return body;
  };

  return {
    configured,
    keyId: () => configured() ? env.RAZORPAY_KEY_ID : null,
    webhookSecret: () => configured() ? env.RAZORPAY_WEBHOOK_SECRET : null,
    createOrder: ({ amount, currency, receipt, notes }) => request('/orders', {
      method: 'POST', body: JSON.stringify({ amount, currency, receipt, notes }),
    }),
    fetchPayment: (paymentId) => request(`/payments/${encodeURIComponent(paymentId)}`),
    // amountInr is in rupees; Razorpay expects paise. Receipt keeps retries traceable.
    refundPayment: ({ paymentId, amountInr, notes }) => request(`/payments/${encodeURIComponent(paymentId)}/refund`, {
      method: 'POST', body: JSON.stringify({ amount: Math.round(Number(amountInr) * 100), speed: 'normal', notes }),
    }),
  };
}

function hasValidHmac(message, suppliedSignature, secret) {
  if (typeof message !== 'string' || !message || typeof suppliedSignature !== 'string' || !secret) return false;
  if (!/^[a-f\d]{64}$/i.test(suppliedSignature)) return false;

  const expected = createHmac('sha256', secret).update(message, 'utf8').digest();
  const supplied = Buffer.from(suppliedSignature, 'hex');
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

/** Validates Razorpay's checkout callback signature over the server-held order id. */
export function verifyCheckoutSignature({ orderId, paymentId, signature, secret }) {
  if (typeof orderId !== 'string' || !orderId.trim() || typeof paymentId !== 'string' || !paymentId.trim()) return false;
  return hasValidHmac(`${orderId}|${paymentId}`, signature, secret);
}

/** Validates webhook bytes exactly as received; caller must pass the raw body. */
export function verifyWebhookSignature({ rawBody, signature, secret }) {
  if (!Buffer.isBuffer(rawBody) || rawBody.length === 0) return false;
  return hasValidHmac(rawBody.toString('utf8'), signature, secret);
}

// These are the intended provider-neutral stages. A transition table is not
// persistence or payment verification; the API must gate confirmation on a
// captured provider payment whose amount/order/currency have been fetched and
// checked server-side.
const TRANSITIONS = Object.freeze({
  HOLD_PENDING: ['PAYMENT_INITIATED', 'HOLD_EXPIRED'],
  PAYMENT_INITIATED: ['PAYMENT_VERIFIED', 'PAYMENT_FAILED', 'HOLD_EXPIRED'],
  PAYMENT_VERIFIED: ['BOOKING_CONFIRMED'],
  PAYMENT_FAILED: [],
  HOLD_EXPIRED: [],
  BOOKING_CONFIRMED: [],
});

export function canTransitionPaymentLifecycle(from, to) {
  return TRANSITIONS[from]?.includes(to) ?? false;
}
