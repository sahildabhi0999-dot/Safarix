import apiClient from './apiClient.js';

export async function getLocalBusLocations() {
  const response = await apiClient.get('/tracking/local-buses');
  return Array.isArray(response?.data) ? response.data : [];
}

export function findLocalBusLocation(snapshots, busNumber) {
  const wanted = String(busNumber || '').trim().toUpperCase();
  if (!wanted || !Array.isArray(snapshots)) return null;
  return snapshots.find((snapshot) => String(snapshot?.busNumber || '').trim().toUpperCase() === wanted) ?? null;
}
