// Settles PENDING cancellation refunds through the payment provider.
// Store and provider are injected so the workflow is testable without MongoDB or network access.
const httpError = (status, message) => Object.assign(new Error(message), { status });

export const createRefundService = ({ store, provider, now = () => new Date() }) => ({
  async process(cancellationId) {
    const cancellation = await store.getCancellation(cancellationId);
    if (!cancellation) throw httpError(404, 'Cancellation not found.');
    if (cancellation.refundStatus === 'PROCESSED') return { alreadyProcessed: true, cancellation };
    if (!(cancellation.refundAmount > 0)) {
      return { alreadyProcessed: false, cancellation: await store.saveRefund(cancellation._id, { refundStatus: 'PROCESSED', refundProcessedAt: now() }) };
    }
    const payment = await store.getPayment(cancellation.bookingId);
    if (!payment || payment.paymentMethod !== 'RAZORPAY' || !payment.transactionId) throw httpError(409, 'This payment cannot be refunded through the provider automatically.');
    if (!provider.configured()) throw httpError(503, 'Payment provider is not configured.');
    try {
      const result = await provider.refundPayment({
        paymentId: payment.transactionId, amountInr: cancellation.refundAmount, notes: { cancellationId: String(cancellation._id), bookingId: String(cancellation.bookingId) },
      });
      const saved = await store.saveRefund(cancellation._id, { refundStatus: 'PROCESSED', providerRefundId: String(result?.id || ''), refundFailureReason: '', refundProcessedAt: now() });
      await store.markPaymentRefunded(cancellation.bookingId);
      return { alreadyProcessed: false, cancellation: saved };
    } catch (error) {
      await store.saveRefund(cancellation._id, { refundStatus: 'FAILED', refundFailureReason: String(error?.code || error?.message || 'REFUND_FAILED').slice(0, 120) });
      throw httpError(502, 'The payment provider rejected or could not complete the refund. It can be retried.');
    }
  },
});
