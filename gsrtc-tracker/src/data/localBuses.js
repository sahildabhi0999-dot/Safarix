// Local buses. Nothing is hardcoded here: the list is filled from the database by
// utils/localNetworkApi.js (GET /tracking/local-network). Each bus points at its route
// (routeId = route code) and assigned conductor (conductorId = conductor record id).

export const LOCAL_BUSES = [];

export const getLocalBus = (busId) => LOCAL_BUSES.find((b) => b.busId === busId) ?? null;
export const getLocalBusesForRoute = (routeId) => LOCAL_BUSES.filter((b) => b.routeId === routeId);
export const getLocalBusByConductor = (conductorId) => LOCAL_BUSES.find((b) => b.conductorId === conductorId) ?? null;
