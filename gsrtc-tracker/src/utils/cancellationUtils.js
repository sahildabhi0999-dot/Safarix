// Pure helpers behind the cancel-booking UI.
export const isCancellableStatus = (status) => status === "CONFIRMED" || status === "PENDING";

export const formatInr = (value) => `₹${Number(value || 0).toLocaleString("en-IN")}`;

export const describeRefund = (refund) => {
  if (!refund || !(refund.amount > 0)) return "No refund applies to this cancellation.";
  const state = refund.status === "PROCESSED" ? "processed" : refund.status === "FAILED" ? "delayed — the depot will retry it" : "pending — it will be settled by the depot";
  return `Refund of ${formatInr(refund.amount)} is ${state}.`;
};

export const hasDeparted = (booking, now = new Date(), graceHours = 0) => {
  // Strict format check first: V8 happily parses odd strings like "undefinedTundefined:00".
  if (!/^\d{4}-\d{2}-\d{2}$/.test(booking?.journeyDate || "") || !/^\d{2}:\d{2}$/.test(booking?.departureTime || "")) return false;
  const departure = new Date(`${booking.journeyDate}T${booking.departureTime}:00`).getTime();
  return Number.isNaN(departure) ? false : departure + graceHours * 36e5 < now.getTime();
};

export const isValidResetPassword = (password, confirm) => {
  if (typeof password !== "string" || Array.from(password).length < 8) return "Password must be at least 8 characters long.";
  if (password !== confirm) return "Passwords do not match.";
  return "";
};
