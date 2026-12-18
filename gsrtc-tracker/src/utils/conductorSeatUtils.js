// Seat filter values shared by the conductor dashboard and passenger-manifest page.
// Seat and passenger data itself comes from the backend (see utils/conductorApi.js).

export const SEAT_FILTER = {
  ALL: "all",
  BOOKED: "booked",
  AVAILABLE: "available",
};

// Unknown/missing filter values fall back to "all".
export function normalizeSeatFilter(value) {
  return Object.values(SEAT_FILTER).includes(value) ? value : SEAT_FILTER.ALL;
}
