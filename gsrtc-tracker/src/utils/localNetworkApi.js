import { useEffect, useState } from "react";
import apiClient from "./apiClient.js";
import { LOCAL_ROUTES } from "../data/localRoutes.js";
import { LOCAL_BUSES } from "../data/localBuses.js";
import { applyLocalNetwork } from "./localNetworkUtils.js";

let loaded = false;
let inflight = null;

// Loads local routes, stops and buses from the database once per session.
export function loadLocalNetwork({ force = false } = {}) {
  if (loaded && !force) return Promise.resolve();
  inflight ||= apiClient.get("/tracking/local-network")
    .then((response) => { applyLocalNetwork(response?.data, LOCAL_ROUTES, LOCAL_BUSES); loaded = true; })
    .finally(() => { inflight = null; });
  return inflight;
}

export function useLocalNetwork() {
  const [state, setState] = useState({ ready: loaded, error: "" });
  useEffect(() => {
    let active = true;
    if (loaded) return undefined;
    loadLocalNetwork()
      .then(() => { if (active) setState({ ready: true, error: "" }); })
      .catch((err) => { if (active) setState({ ready: true, error: err.message || "Unable to load the local bus network." }); });
    return () => { active = false; };
  }, []);
  return state;
}
