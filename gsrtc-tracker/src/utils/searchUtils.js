// Pure functions for the bus search feature. None of these know or care
// whether `buses` came from the mock data file or a future API response —
// that boundary is what keeps this "backend-ready."

/** Converts "4h 10m" -> 250 (minutes). Used for duration sorting only. */
export function parseDurationToMinutes(duration) {
  const hourMatch = duration.match(/(\d+)h/);
  const minMatch = duration.match(/(\d+)m/);
  const hours = hourMatch ? parseInt(hourMatch[1], 10) : 0;
  const minutes = minMatch ? parseInt(minMatch[1], 10) : 0;
  return hours * 60 + minutes;
}

/** "06:40" -> one of four departure-time buckets, for the time-of-day filter. */
export function getDepartureBucket(departureTime) {
  const hour = parseInt(departureTime.split(":")[0], 10);
  if (hour >= 0 && hour < 6) return "Early Morning";
  if (hour >= 6 && hour < 12) return "Morning";
  if (hour >= 12 && hour < 18) return "Afternoon";
  return "Night";
}

/** "06:40" -> one of three fare buckets, for the price filter. */
export function getPriceBucket(fare) {
  if (fare < 300) return "Under ₹300";
  if (fare <= 600) return "₹300 – ₹600";
  return "Above ₹600";
}

/**
 * Validates the search form. Returns an { fieldName: message } object —
 * empty object means valid. Kept separate from the form component so the
 * same rules could be reused server-side later without duplication.
 */
export function validateSearch({ from, to, date, passengers }) {
  const errors = {};

  if (!from) errors.from = "Choose a departure city.";
  if (!to) errors.to = "Choose a destination city.";
  if (from && to && from.trim().toLowerCase() === to.trim().toLowerCase()) {
    errors.to = "Destination must be different from source.";
  }

  if (!date) {
    errors.date = "Choose a journey date.";
  } else {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const chosen = new Date(date);
    if (chosen < today) errors.date = "Journey date can't be in the past.";
  }

  const passengerCount = Number(passengers);
  if (!passengerCount || passengerCount < 1) {
    errors.passengers = "At least 1 passenger is required.";
  }

  return errors;
}

/** Route match — the actual "search" step. Seat sufficiency is handled per
 * result card (see BusResultCard), not here — a sold-out or under-capacity
 * bus should still appear in results with its real status, not vanish. */
export function searchBuses(buses, { from, to }) {
  const fromLower = from.trim().toLowerCase();
  const toLower = to.trim().toLowerCase();

  return buses.filter((bus) => bus.from.toLowerCase() === fromLower && bus.to.toLowerCase() === toLower);
}

/**
 * Applies the filter panel's selections on top of an already-searched result
 * set. Every filter is optional — an empty selection means "no restriction."
 */
export function applyFilters(buses, filters) {
  const { busTypes = [], departureBuckets = [], priceBuckets = [], availableOnly = false } = filters;

  return buses.filter((bus) => {
    if (busTypes.length && !busTypes.includes(bus.busType)) return false;
    if (departureBuckets.length && !departureBuckets.includes(getDepartureBucket(bus.departureTime))) {
      return false;
    }
    if (priceBuckets.length && !priceBuckets.includes(getPriceBucket(bus.fare))) return false;
    if (availableOnly && bus.status === "sold-out") return false;
    return true;
  });
}

export const SORT_OPTIONS = [
  { id: "recommended", label: "Recommended" },
  { id: "price", label: "Lowest price" },
  { id: "departure", label: "Earliest departure" },
  { id: "duration", label: "Shortest duration" },
];

export function sortBuses(buses, sortId) {
  const sorted = [...buses];

  switch (sortId) {
    case "price":
      return sorted.sort((a, b) => a.fare - b.fare);
    case "departure":
      return sorted.sort((a, b) => a.departureTime.localeCompare(b.departureTime));
    case "duration":
      return sorted.sort(
        (a, b) => parseDurationToMinutes(a.duration) - parseDurationToMinutes(b.duration)
      );
    case "recommended":
    default:
      // Recommended = on-time buses first, then by departure time.
      return sorted.sort((a, b) => {
        const aPenalty = a.status === "delayed" ? 1 : a.status === "sold-out" ? 2 : 0;
        const bPenalty = b.status === "delayed" ? 1 : b.status === "sold-out" ? 2 : 0;
        if (aPenalty !== bPenalty) return aPenalty - bPenalty;
        return a.departureTime.localeCompare(b.departureTime);
      });
  }
}
