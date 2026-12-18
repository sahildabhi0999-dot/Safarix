// Local (city) bus routes. Nothing is hardcoded here: the list is filled from the
// database by utils/localNetworkApi.js (GET /tracking/local-network), which keeps this
// exported array's identity so existing imports keep working.
//
//   routeId   route code, e.g. "L1"
//   name      public route number shown to passengers
//   origin / destination   terminal stops
//   keyStops  headline stops used in the "A -> B -> C" summary
//   stops     ORDERED list; minutesFromPrev = scheduled minutes from the previous stop

export const LOCAL_ROUTES = [];

export const getLocalRoute = (routeId) => LOCAL_ROUTES.find((r) => r.routeId === routeId) ?? null;

// "Ahmedabad → Maninagar → Isanpur"
export const getRouteSummary = (route) => route.keyStops.join(" \u2192 ");

// Every distinct stop name across all local routes, alphabetical — feeds the
// From / To dropdowns.
export const getAllLocalStopNames = () =>
  [...new Set(LOCAL_ROUTES.flatMap((r) => r.stops.map((s) => s.name)))].sort((a, b) => a.localeCompare(b));

export const getStopIndex = (route, stopName) => route.stops.findIndex((s) => s.name === stopName);

// Routes on which `from` comes before `to` (either may be empty = no constraint).
export function findRoutesBetween(from, to) {
  return LOCAL_ROUTES.filter((route) => {
    const a = from ? getStopIndex(route, from) : null;
    const b = to ? getStopIndex(route, to) : null;
    if (a === -1 || b === -1) return false;
    if (a !== null && b !== null) return a < b;
    return true;
  });
}
