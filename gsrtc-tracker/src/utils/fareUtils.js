export function readServerBookingPrice(value) {
  const data = value?.data && typeof value.data === 'object' ? value.data : value;
  if (!data || data.currency !== 'INR' || typeof data.totalAmount !== 'number' || !Number.isFinite(data.totalAmount) || data.totalAmount <= 0) return null;
  return data.totalAmount;
}

export function readPaymentOrderAmount(order, bookingAmount) {
  if (!order || order.currency !== 'INR' || !Number.isSafeInteger(order.amount) || order.amount <= 0) return null;
  if (typeof bookingAmount !== 'number' || !Number.isFinite(bookingAmount) || bookingAmount <= 0) return null;
  if (Math.round(bookingAmount * 100) !== order.amount) return null;
  return order.amount / 100;
}
