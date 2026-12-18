const MAX_BOOKING_SEATS = 6;

export function calculateBookingPrice(baseFare, seatCount) {
  const fare = Number(baseFare);
  const count = Number(seatCount);
  if (!Number.isFinite(fare) || fare <= 0 || !Number.isInteger(count) || count < 1 || count > MAX_BOOKING_SEATS) return null;

  const amountMinor = Math.round(fare * count * 100);
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 1) return null;
  return { baseFare: fare, seatCount: count, amountMinor, totalAmount: amountMinor / 100, currency: 'INR' };
}
