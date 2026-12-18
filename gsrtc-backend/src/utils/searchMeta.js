// Pure helpers that turn database rows into the lists the passenger site needs.

export const buildLocations = (routes = [], stops = []) => {
  const names = new Map();
  const add = (value) => {
    const name = String(value || '').trim();
    if (name) names.set(name.toLowerCase(), names.get(name.toLowerCase()) || name);
  };
  routes.forEach((route) => { add(route.source); add(route.destination); });
  stops.forEach((stop) => add(stop.stopName));
  return [...names.values()].sort((a, b) => a.localeCompare(b));
};

// schedules: [{ routeId, baseFare, departureTime }]; routes: Map(routeId -> route)
export const rankPopularRoutes = (schedules = [], routeById = new Map(), limit = 6) => {
  const groups = new Map();
  schedules.forEach((schedule) => {
    const key = String(schedule.routeId);
    if (!routeById.has(key)) return;
    const group = groups.get(key) || { routeId: key, departures: 0, minFare: Infinity, firstDeparture: schedule.departureTime, firstArrival: schedule.arrivalTime };
    group.departures += 1;
    group.minFare = Math.min(group.minFare, Number(schedule.baseFare) || 0);
    if (schedule.departureTime < group.firstDeparture) { group.firstDeparture = schedule.departureTime; group.firstArrival = schedule.arrivalTime; }
    groups.set(key, group);
  });
  return [...groups.values()]
    .sort((a, b) => b.departures - a.departures || a.minFare - b.minFare)
    .slice(0, limit)
    .map((group) => {
      const route = routeById.get(group.routeId);
      return { routeId: group.routeId, from: route.source, to: route.destination, distanceKm: route.distanceKm, durationMinutes: route.durationMinutes, departures: group.departures, startingFare: Number.isFinite(group.minFare) ? group.minFare : 0, firstDeparture: group.firstDeparture, firstArrival: group.firstArrival || '' };
    });
};

export const keyStopsFor = (stopNames = []) => {
  if (stopNames.length <= 3) return [...stopNames];
  return [stopNames[0], stopNames[Math.floor(stopNames.length / 2)], stopNames[stopNames.length - 1]];
};
