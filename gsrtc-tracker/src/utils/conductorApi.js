import apiClient from "./apiClient.js";

const localDateISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export async function getAssignedTrips(date = localDateISO()) {
  const response = await apiClient.get(`/conductor/trips?date=${encodeURIComponent(date)}`);
  return Array.isArray(response?.data) ? response.data : [];
}

export async function updateAssignedTripStatus(scheduleId, status, earlyEndReason = "") {
  return apiClient.request(`/conductor/trips/${encodeURIComponent(scheduleId)}/status`, {
    method: "PATCH",
    body: { status, ...(earlyEndReason ? { earlyEndReason } : {}) },
  });
}

export async function updateAssignedTripLocation(scheduleId, coordinates) {
  return apiClient.post(`/conductor/trips/${encodeURIComponent(scheduleId)}/location`, coordinates);
}

export async function getAssignedTripPassengers(scheduleId) {
  return apiClient.get(`/conductor/trips/${encodeURIComponent(scheduleId)}/passengers`);
}

export async function getLocalTickets(date = localDateISO()) {
  const response = await apiClient.get(`/conductor/local-tickets?date=${encodeURIComponent(date)}`);
  return Array.isArray(response?.data) ? response.data : [];
}

export async function createLocalTicket(ticket) {
  return apiClient.post("/conductor/local-tickets", ticket);
}

export async function reportTripCrowd(scheduleId, passengerCount) {
  return apiClient.post(`/conductor/trips/${encodeURIComponent(scheduleId)}/crowd`, { passengerCount: Number(passengerCount) });
}

export async function changeConductorPassword({ currentPassword, newPassword }) {
  return apiClient.post("/conductor/change-password", { currentPassword, newPassword });
}
