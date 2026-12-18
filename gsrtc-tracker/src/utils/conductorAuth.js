// Ordinary conductor authentication is handled by the GSRTC backend API.
import apiClient from "./apiClient.js";

export const CURRENT_CONDUCTOR_KEY = "gsrtc_current_conductor";
export const CONDUCTOR_TOKEN_KEY = "gsrtc_conductor_token";

export const CONDUCTOR_MESSAGES = {
  notFound: "Conductor account not found.",
  incorrectPassword: "Incorrect password.",
  generic: "Something went wrong. Please try again.",
};

const normalizeId = (id) => (id ?? "").trim().toUpperCase();

export function getCurrentConductor() {
  try {
    return JSON.parse(localStorage.getItem(CURRENT_CONDUCTOR_KEY));
  } catch {
    return null;
  }
}

export function logoutConductor() {
  localStorage.removeItem(CURRENT_CONDUCTOR_KEY);
  localStorage.removeItem(CONDUCTOR_TOKEN_KEY);
}

// Returns { ok: true, conductor } or { ok: false, field, message }.
export async function loginConductor({ employeeId, password }) {
  const cleanId = normalizeId(employeeId);

  try {
    const res = await apiClient.post("/auth/conductor/login", {
      employeeId: cleanId,
      password,
    });

    if (res && res.success && res.conductor) {
      if (res.conductor.conductorType === "LOCAL") {
        localStorage.removeItem(CONDUCTOR_TOKEN_KEY);
        localStorage.removeItem(CURRENT_CONDUCTOR_KEY);
        if (res.token) localStorage.setItem("gsrtc_local_conductor_token", res.token);
        localStorage.setItem("gsrtc_current_local_conductor", JSON.stringify(res.conductor));
      } else {
        localStorage.removeItem("gsrtc_local_conductor_token");
        localStorage.removeItem("gsrtc_current_local_conductor");
        if (res.token) localStorage.setItem(CONDUCTOR_TOKEN_KEY, res.token);
        localStorage.setItem(CURRENT_CONDUCTOR_KEY, JSON.stringify(res.conductor));
      }
      return { ok: true, conductor: res.conductor };
    }
    return { ok: false, field: "employeeId", message: CONDUCTOR_MESSAGES.notFound };
  } catch (err) {
    return {
      ok: false,
      field: err.field || (err.status === 401 ? "password" : "employeeId"),
      message: err.message || CONDUCTOR_MESSAGES.generic,
    };
  }
}