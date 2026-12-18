import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import LiveLocationMap from "./LiveLocationMap.jsx";
import apiClient from "../utils/apiClient.js";

const POLL_MS = 15000;
const FRESHNESS = {
  LIVE: { label: "Live", style: "bg-emerald-100 text-emerald-800" },
  DELAYED_SIGNAL: { label: "Signal delayed", style: "bg-amber-100 text-amber-900" },
  OFFLINE: { label: "Offline", style: "bg-slate-200 text-slate-700" },
  UNAVAILABLE: { label: "No location yet", style: "bg-slate-200 text-slate-700" },
};

// Real intercity tracking: shows the conductor-reported position of a bus on the passenger's confirmed booking.
export default function LiveBusStatus({ busId }) {
  const navigate = useNavigate();
  const [status, setStatus] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = () => apiClient.get(`/tracking/buses/${encodeURIComponent(busId)}`)
      .then((response) => { if (active) { setStatus(response?.data || null); setError(""); } })
      .catch((err) => { if (active) setError(err.message || "Unable to load live status."); })
      .finally(() => { if (active) setLoading(false); });
    load();
    const timer = window.setInterval(load, POLL_MS);
    return () => { active = false; window.clearInterval(timer); };
  }, [busId]);

  const freshness = FRESHNESS[status?.locationStatus] || FRESHNESS.UNAVAILABLE;
  const loc = status?.location;
  return (
    <div className="min-h-screen pb-10 pt-20 sm:pt-24">
      <div className="container-page max-w-2xl">
        <button type="button" onClick={() => navigate(-1)} className="btn-outline mb-4 rounded-xl px-4 py-2 text-xs font-bold">← Back</button>
        <section className="card p-6" aria-live="polite">
          <h1 className="text-xl font-extrabold text-ink">Live bus status 📡</h1>
          {loading && <p className="mt-3 text-sm text-ink-400">Loading…</p>}
          {error && <p role="alert" className="mt-3 text-sm text-status-error">{error}</p>}
          {status && status.tripStatus === "NOT_RUNNING" && (
            <p className="mt-3 text-sm text-ink-400">This bus is not on a running trip right now. Live location appears once the conductor starts the trip.</p>
          )}
          {status && status.tripStatus === "RUNNING" && (
            <div className="mt-3 space-y-3 text-sm">
              <p className="font-bold text-ink">{status.busName || "Bus"} · {status.busNumber}</p>
              <p className="text-ink-400">{status.from} → {status.to} · {status.departureTime}–{status.arrivalTime}</p>
              <span className={`inline-block rounded-full px-3 py-1 text-xs font-bold ${freshness.style}`}>{freshness.label}</span>
              {loc ? (
                <div className="space-y-3 rounded-2xl border border-paper-line p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="font-mono text-xs text-ink">
                      {Number(loc.latitude).toFixed(5)}, {Number(loc.longitude).toFixed(5)}
                      {loc.speedKmh ? ` · ${Math.round(loc.speedKmh)} km/h` : ""}
                    </p>
                    <p className="text-xs text-ink-400">Updated {new Date(loc.timestamp).toLocaleTimeString("en-IN")}</p>
                  </div>
                  <LiveLocationMap
                    markers={[
                      {
                        id: busId,
                        latitude: loc.latitude,
                        longitude: loc.longitude,
                        title: `${status.busName || "Bus"} (${status.busNumber})`,
                        subtitle: `${status.from} → ${status.to}${loc.speedKmh ? ` · ${Math.round(loc.speedKmh)} km/h` : ""}`,
                        badge: status.busNumber || "BUS",
                      },
                    ]}
                  />
                </div>
              ) : <p className="text-ink-400">The conductor has not shared a location yet.</p>}
              <p className="text-xs text-ink-400">Refreshes every 15 seconds.</p>
            </div>
          )}
          <Link to="/profile/bookings" className="mt-5 inline-block text-xs font-bold text-signal hover:underline">Back to my bookings</Link>
        </section>
      </div>
    </div>
  );
}
