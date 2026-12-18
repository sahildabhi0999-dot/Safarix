// Replaces the contents of the shared LOCAL_ROUTES / LOCAL_BUSES arrays in place so every
// module that imported them sees the database data. Invalid rows are skipped.
export function applyLocalNetwork(network, routesTarget, busesTarget) {
  const routes = (Array.isArray(network?.routes) ? network.routes : []).filter((r) => r && r.routeId && Array.isArray(r.stops) && r.stops.length >= 2);
  const routeIds = new Set(routes.map((r) => r.routeId));
  const buses = (Array.isArray(network?.buses) ? network.buses : []).filter((b) => b && b.busId && routeIds.has(b.routeId));
  routesTarget.splice(0, routesTarget.length, ...routes);
  busesTarget.splice(0, busesTarget.length, ...buses.map((b) => ({ initialStopIndex: 0, ...b })));
  return { routes: routesTarget.length, buses: busesTarget.length };
}
