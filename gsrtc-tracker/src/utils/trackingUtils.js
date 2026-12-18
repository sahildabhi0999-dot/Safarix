// Simulates "live" position from the bus's own scheduled departure/arrival
// times compared against the real current time — not a random or fixed
// fake value. There's no GPS feed, so this is honestly a simulation: if
// this bus's daily run were happening right now, here's roughly where it
// would be. See the disclosure text in LiveTracking.jsx.

function timeToMinutes(time) {
  const [h, m] = time.split(":").map(Number);
  return h * 60 + m;
}

/**
 * Returns { state, progress, departure, arrival }.
 * `state` is "before" | "enroute" | "arrived".
 * `progress` is 0-1, only meaningful when state is "enroute".
 * `departure`/`arrival` are real Date objects for today's scheduled run
 * (arrival rolls to the next calendar day if the route crosses midnight).
 */
export function getLiveStatus(bus, now = new Date()) {
  const [depH, depM] = bus.departureTime.split(":").map(Number);
  const [arrH, arrM] = bus.arrivalTime.split(":").map(Number);

  // Check yesterday's scheduled run first: for a route that crosses
  // midnight (e.g. departs 22:30, arrives 02:35), checking tracking at
  // 1 AM should recognize last night's run is still going, not conclude
  // today's departure just hasn't happened yet.
  const yesterdayDeparture = new Date(now);
  yesterdayDeparture.setDate(yesterdayDeparture.getDate() - 1);
  yesterdayDeparture.setHours(depH, depM, 0, 0);
  const yesterdayArrival = new Date(yesterdayDeparture);
  yesterdayArrival.setHours(arrH, arrM, 0, 0);
  if (yesterdayArrival <= yesterdayDeparture) {
    yesterdayArrival.setDate(yesterdayArrival.getDate() + 1);
  }
  if (now >= yesterdayDeparture && now <= yesterdayArrival) {
    const progress = (now - yesterdayDeparture) / (yesterdayArrival - yesterdayDeparture);
    return { state: "enroute", progress, departure: yesterdayDeparture, arrival: yesterdayArrival };
  }

  // Today's scheduled run. Note: once yesterday's overnight run (if any)
  // has finished, the gap before tonight's departure always resolves to
  // "before" rather than "arrived" — telling someone checking at 3 AM when
  // the next bus leaves is more useful than confirming the last one already
  // did, and both describe the same real gap correctly, just anchored to
  // different runs.
  const departure = new Date(now);
  departure.setHours(depH, depM, 0, 0);
  const arrival = new Date(departure);
  arrival.setHours(arrH, arrM, 0, 0);
  if (arrival <= departure) {
    arrival.setDate(arrival.getDate() + 1); // route crosses midnight
  }

  if (now < departure) {
    return { state: "before", progress: 0, departure, arrival };
  }
  if (now > arrival) {
    return { state: "arrived", progress: 1, departure, arrival };
  }

  const progress = (now - departure) / (arrival - departure);
  return { state: "enroute", progress, departure, arrival };
}

/**
 * Given stops (from getBusStops, each with a `fraction`) and a progress
 * value, returns the current position described as either "at <stop>" (if
 * progress lands exactly on a stop) or "between <a> and <b>".
 */
export function describePosition(stops, progress) {
  const exact = stops.find((s) => Math.abs(s.fraction - progress) < 0.005);
  if (exact) return `at ${exact.name}`;

  for (let i = 0; i < stops.length - 1; i++) {
    if (progress >= stops[i].fraction && progress <= stops[i + 1].fraction) {
      return `between ${stops[i].name} and ${stops[i + 1].name}`;
    }
  }
  return "en route";
}
