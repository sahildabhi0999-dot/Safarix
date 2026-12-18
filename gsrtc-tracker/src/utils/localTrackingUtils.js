// Simulated live tracking for LOCAL buses (frontend demo — no GPS, no API).
//
// Backend-friendly shape: the rest of the UI only consumes
// getLocalBusSnapshot(), which returns what a GPS feed would later supply:
//   { busId, routeId, busNumber, conductorId, tripStatus, status,
//     stopIndex, currentStop, nextStop, minutesToNext }
// To go live, replace the simulation store below with data from the backend;
// pages/components do not change.
//
// The simulation: one tick = one simulated minute, every TICK_MS of real time.

import { useSyncExternalStore } from "react";
import { LOCAL_BUSES } from "../data/localBuses.js";
import { getLocalRoute } from "../data/localRoutes.js";

export const FLEET_KEY = "gsrtc_local_fleet";
export const TICK_MS = 8000;
const LAYOVER_TICKS = 3;

export const LOCAL_TRIP_STATUS = {
  NOT_STARTED: "Not Started",
  ACTIVE: "Active",
  COMPLETED: "Completed",
};

export const BUS_STATUS_LABEL = {
  [LOCAL_TRIP_STATUS.ACTIVE]: "On Route",
  [LOCAL_TRIP_STATUS.NOT_STARTED]: "Not Started",
  [LOCAL_TRIP_STATUS.COMPLETED]: "Trip Completed",
};

// Early-termination record for the current trip (cleared whenever a trip starts).
const NO_EARLY_END = { endedEarly: false, endReason: null, endedAt: null, endedStop: null };

function seedState(bus) {
  const route = getLocalRoute(bus.routeId);
  const next = route.stops[bus.initialStopIndex + 1];
  return {
    tripStatus: LOCAL_TRIP_STATUS.ACTIVE,
    stopIndex: bus.initialStopIndex,
    minutesToNext: next ? next.minutesFromPrev : 0,
    autoRestart: true,
    layover: 0,
    ...NO_EARLY_END,
  };
}

function readFleet() {
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(FLEET_KEY)) ?? {};
  } catch {
    saved = {};
  }
  const fleet = {};
  LOCAL_BUSES.forEach((bus) => {
    const state = saved[bus.busId] ?? seedState(bus);
    // Older saved state froze a completed bus while its conductor was signed in
    // (the removed Start Trip flow). Only a real early end may stay stopped.
    if (state.tripStatus === LOCAL_TRIP_STATUS.COMPLETED && state.autoRestart === false && !state.endedEarly) {
      state.autoRestart = true;
    }
    fleet[bus.busId] = state;
  });
  return fleet;
}

// ---- tiny external store ---------------------------------------------------
let fleet = null;
let timer = null;
const listeners = new Set();

const getFleet = () => (fleet ??= readFleet());

function commit(next) {
  fleet = next;
  try {
    localStorage.setItem(FLEET_KEY, JSON.stringify(next));
  } catch {
    /* storage unavailable — keep running in memory */
  }
  listeners.forEach((l) => l());
}

function tick() {
  const next = { ...getFleet() };
  LOCAL_BUSES.forEach((bus) => {
    const route = getLocalRoute(bus.routeId);
    const s = { ...next[bus.busId] };
    const last = route.stops.length - 1;

    if (s.tripStatus === LOCAL_TRIP_STATUS.ACTIVE) {
      s.minutesToNext -= 1;
      if (s.minutesToNext <= 0) {
        s.stopIndex += 1;
        if (s.stopIndex >= last) {
          s.stopIndex = last;
          s.minutesToNext = 0;
          s.tripStatus = LOCAL_TRIP_STATUS.COMPLETED;
          // Reaching the final stop is a normal completion: restart after the layover.
          s.autoRestart = true;
          s.layover = 0;
        } else {
          s.minutesToNext = route.stops[s.stopIndex + 1].minutesFromPrev;
        }
      }
    } else if (s.tripStatus === LOCAL_TRIP_STATUS.COMPLETED && s.autoRestart) {
      s.layover += 1;
      if (s.layover >= LAYOVER_TICKS) Object.assign(s, freshTrip(route));
    }
    next[bus.busId] = s;
  });
  commit(next);
}

function freshTrip(route) {
  return {
    tripStatus: LOCAL_TRIP_STATUS.ACTIVE,
    stopIndex: 0,
    minutesToNext: route.stops[1].minutesFromPrev,
    autoRestart: true,
    layover: 0,
    ...NO_EARLY_END,
  };
}

function subscribe(listener) {
  listeners.add(listener);
  if (!timer) timer = window.setInterval(tick, TICK_MS);
  const onStorage = (e) => {
    if (e.key === FLEET_KEY) {
      fleet = readFleet();
      listeners.forEach((l) => l());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
    if (listeners.size === 0 && timer) {
      window.clearInterval(timer);
      timer = null;
    }
  };
}

// React hook: the current simulated fleet state (re-renders on every tick).
export function useLocalFleet() {
  return useSyncExternalStore(subscribe, getFleet, getFleet);
}

// ---- conductor actions -----------------------------------------------------
// True while the bus is short of its final stop (ending now is an early end).
export function isEarlyEnd(bus, fleetState) {
  const route = getLocalRoute(bus.routeId);
  const s = fleetState[bus.busId] ?? seedState(bus);
  return s.stopIndex < route.stops.length - 1;
}

// Ends the running trip.
//   final stop reached -> normal completion (no reason; the bus restarts after the layover)
//   before final stop  -> a non-empty reason is required; the bus does NOT restart
// Returns { ok, message? }.
export function endLocalTrip(busId, reason = "") {
  const bus = LOCAL_BUSES.find((b) => b.busId === busId);
  const current = getFleet()[busId];
  if (!bus || !current || current.tripStatus !== LOCAL_TRIP_STATUS.ACTIVE) return { ok: false, message: "No active trip." };

  const route = getLocalRoute(bus.routeId);
  if (current.stopIndex >= route.stops.length - 1) {
    commit({
      ...getFleet(),
      [busId]: { ...current, tripStatus: LOCAL_TRIP_STATUS.COMPLETED, minutesToNext: 0, autoRestart: true, layover: 0, ...NO_EARLY_END },
    });
    return { ok: true };
  }

  const trimmed = String(reason).trim();
  if (!trimmed) return { ok: false, message: "A reason is required to end the trip early." };
  commit({
    ...getFleet(),
    [busId]: {
      ...current,
      tripStatus: LOCAL_TRIP_STATUS.COMPLETED,
      minutesToNext: 0,
      autoRestart: false,
      layover: 0,
      endedEarly: true,
      endReason: trimmed,
      endedAt: new Date().toISOString(),
      endedStop: route.stops[current.stopIndex].name,
    },
  });
  return { ok: true };
}

// ---- derived, backend-friendly snapshot ------------------------------------
export function getLocalBusSnapshot(bus, fleetState) {
  const route = getLocalRoute(bus.routeId);
  const s = fleetState[bus.busId] ?? seedState(bus);
  const next = route.stops[s.stopIndex + 1] ?? null;
  return {
    busId: bus.busId,
    routeId: bus.routeId,
    busNumber: bus.busNumber,
    conductorId: bus.conductorId,
    tripStatus: s.tripStatus,
    status: BUS_STATUS_LABEL[s.tripStatus],
    stopIndex: s.stopIndex,
    currentStop: route.stops[s.stopIndex].name,
    nextStop: next ? next.name : null,
    minutesToNext: s.tripStatus === LOCAL_TRIP_STATUS.ACTIVE ? s.minutesToNext : null,
    endedEarly: Boolean(s.endedEarly),
    endReason: s.endReason ?? null,
    endedAt: s.endedAt ?? null,
    endedStop: s.endedStop ?? null,
  };
}

// Minutes until the bus reaches route stop `targetIndex`.
//   0    -> bus is at that stop now
//   null -> bus already passed it, trip not running, or no data
export function getEtaToStop(snapshot, route, targetIndex) {
  if (snapshot.tripStatus !== LOCAL_TRIP_STATUS.ACTIVE) return null;
  if (targetIndex < snapshot.stopIndex) return null;
  if (targetIndex === snapshot.stopIndex) return 0;
  let minutes = snapshot.minutesToNext;
  for (let i = snapshot.stopIndex + 2; i <= targetIndex; i++) minutes += route.stops[i].minutesFromPrev;
  return minutes;
}

export const formatEta = (minutes) => (minutes === null || minutes === undefined ? "\u2014" : minutes === 0 ? "Now" : `${minutes} min`);

// "departed" | "current" | "upcoming" for the live-details timeline.
export function getStopProgress(snapshot, stopIndex) {
  if (snapshot.tripStatus === LOCAL_TRIP_STATUS.NOT_STARTED) return "upcoming";
  if (stopIndex < snapshot.stopIndex) return "departed";
  if (stopIndex === snapshot.stopIndex) return "current";
  return "upcoming";
}
