import { useEffect, useState } from "react";
import apiClient from "./apiClient.js";
export { formatDuration } from "./durationUtils.js";

let cached = null;
let inflight = null;

// Cities and popular routes come from the database via /search/meta (cached for the session).
export function loadSearchMeta() {
  if (cached) return Promise.resolve(cached);
  inflight ||= apiClient.get("/search/meta")
    .then((response) => {
      cached = {
        locations: Array.isArray(response?.data?.locations) ? response.data.locations : [],
        popularRoutes: Array.isArray(response?.data?.popularRoutes) ? response.data.popularRoutes : [],
      };
      return cached;
    })
    .finally(() => { inflight = null; });
  return inflight;
}

export function useSearchMeta() {
  const [state, setState] = useState(cached ? { ...cached, loading: false, error: "" } : { locations: [], popularRoutes: [], loading: true, error: "" });
  useEffect(() => {
    let active = true;
    if (cached) return undefined;
    loadSearchMeta()
      .then((meta) => { if (active) setState({ ...meta, loading: false, error: "" }); })
      .catch((err) => { if (active) setState({ locations: [], popularRoutes: [], loading: false, error: err.message || "Unable to load routes." }); });
    return () => { active = false; };
  }, []);
  return state;
}
