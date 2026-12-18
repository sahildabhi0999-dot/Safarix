// Backend authentication plus a passwordless local demo available only in Vite dev.

import { DEMO_LOCAL_CONDUCTORS } from "../data/localConductors.js";
import apiClient from "./apiClient.js";
import { CONDUCTOR_TOKEN_KEY, CURRENT_CONDUCTOR_KEY } from "./conductorAuth.js";

export const LOCAL_CONDUCTORS_KEY = "gsrtc_local_conductors";
export const CURRENT_LOCAL_CONDUCTOR_KEY = "gsrtc_current_local_conductor";
export const LOCAL_CONDUCTOR_TOKEN_KEY = "gsrtc_local_conductor_token";
export const LOCAL_CONDUCTOR_DEMO_ENABLED =
  typeof __LOCAL_CONDUCTOR_DEMO_ENABLED__ !== "undefined" &&
  __LOCAL_CONDUCTOR_DEMO_ENABLED__ === true;

export const LOCAL_CONDUCTOR_MESSAGES = {
  notFound: "Local conductor account not found.",
  incorrectPassword: "Incorrect password.",
  generic: "Something went wrong. Please try again.",
};

const normalizeId = (id) => (id ?? "").trim().toUpperCase();
const DEMO_CONDUCTOR_IDS = new Set(DEMO_LOCAL_CONDUCTORS.map(({ employeeId }) => normalizeId(employeeId)));

export const isLocalDemoConductorId = (employeeId) => DEMO_CONDUCTOR_IDS.has(normalizeId(employeeId));

export function getLocalConductors() {
  try {
    const list = JSON.parse(localStorage.getItem(LOCAL_CONDUCTORS_KEY));
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function getCurrentLocalConductor() {
  try {
    const current = JSON.parse(localStorage.getItem(CURRENT_LOCAL_CONDUCTOR_KEY));
    if (
      current &&
      isLocalDemoConductorId(current.employeeId) &&
      !LOCAL_CONDUCTOR_DEMO_ENABLED &&
      !localStorage.getItem(LOCAL_CONDUCTOR_TOKEN_KEY)
    ) {
      localStorage.removeItem(CURRENT_LOCAL_CONDUCTOR_KEY);
      return null;
    }
    return current;
  } catch {
    return null;
  }
}

export function logoutLocalConductor() {
  localStorage.removeItem(CURRENT_LOCAL_CONDUCTOR_KEY);
  localStorage.removeItem(LOCAL_CONDUCTOR_TOKEN_KEY);
}

export function seedDemoLocalConductors({ storage = localStorage } = {}) {
  if (!LOCAL_CONDUCTOR_DEMO_ENABLED) return;

  const existing = getLocalConductors();
  const retained = existing.filter((record) => !isLocalDemoConductorId(record.employeeId));
  const demos = DEMO_LOCAL_CONDUCTORS.map((demo) => ({ ...demo, createdAt: new Date().toISOString() }));
  storage.setItem(LOCAL_CONDUCTORS_KEY, JSON.stringify([...retained, ...demos]));
}

// Returns { ok: true, conductor } or { ok: false, field, message }.
export async function loginLocalConductor(
  { employeeId, password },
  { api = apiClient, storage = globalThis.localStorage } = {}
) {
  const cleanId = normalizeId(employeeId);

  // Local demos are passwordless browser fixtures and never call the backend.
  if (LOCAL_CONDUCTOR_DEMO_ENABLED) {
    const demo = DEMO_LOCAL_CONDUCTORS.find((record) => normalizeId(record.employeeId) === cleanId);
    if (demo) {
      const conductor = { ...demo, createdAt: new Date().toISOString() };
      storage.removeItem(CONDUCTOR_TOKEN_KEY);
      storage.removeItem(CURRENT_CONDUCTOR_KEY);
      storage.removeItem(LOCAL_CONDUCTOR_TOKEN_KEY);
      storage.setItem(CURRENT_LOCAL_CONDUCTOR_KEY, JSON.stringify(conductor));
      return { ok: true, conductor };
    }
  }

  // Ordinary conductor authentication remains backend-only.
  try {
    const res = await api.post("/auth/conductor/login", {
      employeeId: cleanId,
      password,
    });

    if (res && res.success && res.conductor) {
      if (res.conductor.conductorType !== "LOCAL") {
        return { ok: false, field: "employeeId", message: LOCAL_CONDUCTOR_MESSAGES.notFound };
      }
      storage.removeItem(CONDUCTOR_TOKEN_KEY);
      storage.removeItem(CURRENT_CONDUCTOR_KEY);
      if (res.token) storage.setItem(LOCAL_CONDUCTOR_TOKEN_KEY, res.token);
      storage.setItem(CURRENT_LOCAL_CONDUCTOR_KEY, JSON.stringify(res.conductor));
      return { ok: true, conductor: res.conductor };
    }
    return { ok: false, field: "employeeId", message: LOCAL_CONDUCTOR_MESSAGES.notFound };
  } catch (err) {
    if (err.status === 404) {
      return { ok: false, field: "employeeId", message: LOCAL_CONDUCTOR_MESSAGES.notFound };
    }
    if (err.status === 401) {
      return { ok: false, field: "password", message: LOCAL_CONDUCTOR_MESSAGES.incorrectPassword };
    }
    if (err.field) {
      return { ok: false, field: err.field, message: err.message };
    }
    return { ok: false, field: "employeeId", message: LOCAL_CONDUCTOR_MESSAGES.generic };
  }
}
