import { useEffect, useState } from "react";
import { useLocalNetwork } from "../utils/localNetworkApi.js";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { Arrow, BusMark, Pin, Route as RouteIcon } from "../components/icons.jsx";
import LiveLocationMap from "../components/LiveLocationMap.jsx";
import LocalStopTimeline from "../components/local/LocalStopTimeline.jsx";
import { getLocalBus } from "../data/localBuses.js";
import { getLocalRoute, getRouteSummary } from "../data/localRoutes.js";
import { findLocalBusLocation, getLocalBusLocations } from "../utils/trackingApi.js";

function Stat({ label, value }) {
  return (
    <div className="card flex flex-col gap-2 rounded-2xl border border-blue-100 bg-white/95 px-4 py-4 shadow-sm">
      <span className="text-[10px] font-bold uppercase tracking-[0.1em] text-ink-400">{label}</span>
      <span className="break-words font-mono text-base font-semibold text-ink tnum">{value}</span>
    </div>
  );
}

export default function LocalBusDetails() {
  const network = useLocalNetwork();
  const { busId } = useParams();
  const [params] = useSearchParams();
  const bus = getLocalBus(busId);
  const [locations, setLocations] = useState([]);
  const [trackingUnavailable, setTrackingUnavailable] = useState(false);

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const snapshots = await getLocalBusLocations();
        if (active) {
          setLocations(snapshots);
          setTrackingUnavailable(false);
        }
      } catch {
        if (active) {
          setLocations([]);
          setTrackingUnavailable(true);
        }
      }
    };
    void refresh();
    const timer = window.setInterval(refresh, 15000);
    return () => { active = false; window.clearInterval(timer); };
  }, [bus?.busNumber]);

  if (!network.ready) return <section className="pb-10 pt-24"><div className="container-page text-sm text-ink-400" role="status">Loading bus details…</div></section>;
  if (!bus) return <Navigate to="/local-bus" replace />;

  const route = getLocalRoute(bus.routeId);
  const locationReport = findLocalBusLocation(locations, bus.busNumber);
  const coordinates = locationReport?.location;
  const hasCoordinates = coordinates?.latitude != null && coordinates?.longitude != null && Number.isFinite(Number(coordinates.latitude)) && Number.isFinite(Number(coordinates.longitude));
  const reportTime = coordinates?.timestamp ? new Date(coordinates.timestamp) : null;
  const reportTimeLabel = reportTime && !Number.isNaN(reportTime.getTime()) ? reportTime.toLocaleString() : null;
  const from = params.get("from") ?? "";
  const to = params.get("to") ?? "";

  return (
    <section className="pb-10 pt-20 sm:pb-12 sm:pt-24">
      <div className="container-page flex flex-col gap-5">
        <Link to="/local-bus" className="inline-flex min-h-11 w-fit items-center gap-2 text-sm font-semibold text-ink-400 transition hover:text-navy"><Arrow className="h-4 w-4 rotate-180" />Back to local routes 🚌</Link>

        <header className="rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-blue-700 p-5 text-white shadow-lift sm:p-7">
          <div className="flex flex-wrap items-center gap-4">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white/10 font-mono text-xl font-bold ring-1 ring-white/20">{route.name}</span>
            <div>
              <span className="text-xs font-bold uppercase tracking-wider text-blue-200">📍 Local route details</span>
              <h1 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">{bus.busNumber}</h1>
              <p className="mt-1 text-sm text-blue-100">{getRouteSummary(route)}</p>
            </div>
          </div>
        </header>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Route 🗺️" value={route.name} />
          <Stat label="Bus 🚌" value={bus.busNumber} />
          <Stat label="Listed stops 📍" value={route.stops.length} />
          <Stat label="Live GPS 📡" value={hasCoordinates ? (locationReport.locationStatus === "CURRENT" ? "Reported" : "Last report") : "Unavailable"} />
        </div>

        <div className="grid gap-4 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="space-y-4">
            <section className="card rounded-3xl border border-blue-100 bg-white/95 p-5 shadow-card sm:p-6" aria-live="polite">
              <div className="flex items-center gap-2 border-b border-paper-line pb-3">
                <Pin className="h-4 w-4 text-signal" />
                <h2 className="text-sm font-bold text-ink">Reported bus location 📍</h2>
              </div>
              {hasCoordinates ? (
                <div className="mt-4 space-y-3">
                  <p className={`text-sm font-semibold ${locationReport.locationStatus === "CURRENT" ? "text-status-success" : "text-amber-700"}`}>
                    {locationReport.locationStatus === "CURRENT" ? "Current location report" : "Last reported location · may be stale"}
                  </p>
                  <p className="font-mono text-sm font-semibold text-ink tnum">
                    {Number(coordinates.latitude).toFixed(5)}, {Number(coordinates.longitude).toFixed(5)}
                    {coordinates.speedKmh > 0 ? ` · ${Math.round(coordinates.speedKmh)} km/h` : ""}
                  </p>
                  {reportTimeLabel && <p className="text-xs text-ink-400">Reported {reportTimeLabel}</p>}
                  <LiveLocationMap
                    heightClass="h-56 sm:h-64"
                    markers={[
                      {
                        id: bus.busId,
                        latitude: coordinates.latitude,
                        longitude: coordinates.longitude,
                        title: `Bus ${bus.busNumber}`,
                        subtitle: `${getRouteSummary(route)}${reportTimeLabel ? ` · ${reportTimeLabel}` : ""}`,
                        badge: bus.busNumber,
                      },
                    ]}
                  />
                </div>
              ) : (
                <p role="status" className="mt-4 rounded-xl bg-amber-50 p-3 text-sm leading-relaxed text-amber-900">
                  {trackingUnavailable ? "Location updates could not be loaded. No simulated position or ETA is shown." : "No live GPS position has been reported for this bus. No simulated position or ETA is shown."}
                </p>
              )}
              <p className="mt-3 text-xs leading-relaxed text-ink-400">Coordinates appear only when the tracking service receives a report from an assigned conductor device.</p>
            </section>

            <div className="rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-50 to-white p-5">
              <h2 className="flex items-center gap-2 text-sm font-bold text-ink"><BusMark className="h-4 w-4 text-signal" /> Riding a local bus 🚌</h2>
              <p className="mt-2 text-sm leading-relaxed text-ink-400">Local buses cannot be pre-booked or seat-reserved here. Board at your stop and get your ticket from the conductor.</p>
            </div>
          </div>

          <section className="card rounded-3xl border border-blue-100 bg-white/95 p-5 shadow-card sm:p-6">
            <h2 className="mb-5 flex items-center gap-2 border-b border-paper-line pb-4 text-sm font-bold uppercase tracking-[0.12em] text-ink"><RouteIcon className="h-4 w-4 text-signal" /> Stops on route {route.name} 🗺️</h2>
            <LocalStopTimeline route={route} highlight={[from, to].filter(Boolean)} />
          </section>
        </div>
      </div>
    </section>
  );
}
