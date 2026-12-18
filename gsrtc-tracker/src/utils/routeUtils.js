/**
 * Fallback stop list for a bus whose API record carries no stops: a plain
 * departure/arrival pair. Real route stops come from the backend (bus.stops).
 */
export function getBusStops(bus) {
  return [
    { name: bus.from, time: bus.departureTime, kind: "departure", fraction: 0 },
    { name: bus.to, time: bus.arrivalTime, kind: "arrival", fraction: 1 },
  ];
}
