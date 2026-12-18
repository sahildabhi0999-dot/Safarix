import { useEffect, useMemo, useRef, useState } from "react";
import { useLocalNetwork } from "../utils/localNetworkApi.js";
import { Link } from "react-router-dom";
import { Arrow, Pin, Route as RouteIcon, Search, Check, BusMark } from "../components/icons.jsx";
import { SelectField } from "../components/FormControls.jsx";
import LiveLocationMap from "../components/LiveLocationMap.jsx";
import LocalBusCard from "../components/local/LocalBusCard.jsx";
import {
  LOCAL_ROUTES,
  findRoutesBetween,
  getAllLocalStopNames,
  getRouteSummary,
  getStopIndex,
} from "../data/localRoutes.js";
import { getLocalBusesForRoute } from "../data/localBuses.js";
import { findLocalBusLocation, getLocalBusLocations } from "../utils/trackingApi.js";


const notes = [
  "No pre-booking",
  "No seat reservation",
  "Board the bus, get a ticket from the conductor",
];

function RouteScenery() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-[44%] lg:block">
      <svg viewBox="0 0 200 112" preserveAspectRatio="xMaxYMax meet" className="absolute inset-x-0 bottom-0 h-full w-full">
        <path fill="#dbeafe" d="M0 93V65h15V49h17v44h7V34h22v59h9V57h17v36h9V42h22v51h9V61h17v32h10V48h18v45h16v19H0z" />
        <path d="M0 100H200" fill="none" stroke="#93c5fd" strokeWidth="10" />
        <path d="M0 100H200" fill="none" stroke="#fff" strokeDasharray="9 8" strokeWidth="1.5" />
      </svg>
      <span className="absolute bottom-7 right-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-white bg-white/90 text-signal shadow-md">
        <BusMark className="h-7 w-7" />
      </span>
    </div>
  );
}

// Passenger-facing Local Bus Tracking page (/local-bus). Browse-only: choosing a
// bus opens its live details — nothing is reserved or booked.
export default function LocalBus() {
  const network = useLocalNetwork();
  const STOP_NAMES = getAllLocalStopNames();
  const resultsRef = useRef(null);
  const [values, setValues] = useState({ from: "", to: "" });
  const [error, setError] = useState("");
  const [locations, setLocations] = useState([]);
  const [trackingUnavailable, setTrackingUnavailable] = useState(false);
  // What the results panel shows: { type: "stops", from, to } | { type: "route", routeId } | null
  const [search, setSearch] = useState(null);

  useEffect(() => {
    let active = true;
    const refreshLocations = async () => {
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
    void refreshLocations();
    const timer = window.setInterval(refreshLocations, 15000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  const scrollToResults = () =>
    window.setTimeout(() => resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setError("");
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const { from, to } = values;
    if (!from || !to) return setError("Select both a boarding stop and a destination stop.");
    if (from === to) return setError("Boarding and destination stops must be different.");
    setError("");
    setSearch({ type: "stops", from, to });
    scrollToResults();
  };

  const showRoute = (routeId) => {
    setSearch({ type: "route", routeId });
    scrollToResults();
  };

  // Routes (and boarding context) behind the current results panel.
  const results = useMemo(() => {
    if (!search) return null;
    if (search.type === "route") {
      return { routes: LOCAL_ROUTES.filter((r) => r.routeId === search.routeId), from: "", to: "" };
    }
    return { routes: findRoutesBetween(search.from, search.to), from: search.from, to: search.to };
  }, [search]);

  const swap = () => setValues((prev) => ({ from: prev.to, to: prev.from }));

  return (
    <>
      {/* Header + finder */}
      <section className="local-bus-hero pt-20 pb-9 sm:pt-24 sm:pb-10">
        <div className="container-page">
          <div className="grid grid-cols-1 items-center gap-7 lg:grid-cols-[1fr_0.9fr] lg:gap-10">
            <div className="flex flex-col items-start gap-5">
              <span className="kicker"><span aria-hidden="true">🚌</span> Safarix Local Bus</span>
              <h1 className="text-[2.4rem] font-bold leading-[1.05] tracking-tight text-ink sm:text-6xl">
                Local bus <span className="text-signal">tracking 📡</span>
              </h1>
              <p className="max-w-md text-sm leading-relaxed text-ink-400 sm:text-base">
                Browse city routes, choose your stops, and view a GPS report when a conductor device has shared a location.
              </p>
              <ul className="flex flex-wrap gap-x-5 gap-y-2 pt-1">
                {notes.map((note) => (
                  <li key={note} className="flex max-w-[230px] items-center gap-2.5 text-sm font-medium text-ink">
                    <Check className="h-4 w-4 shrink-0 text-status-success" />
                    {note}
                  </li>
                ))}
              </ul>
              <Link to="/" className="inline-flex min-h-[44px] items-center gap-2 text-sm font-medium text-ink-400 hover:text-ink">
                <Arrow className="h-4 w-4 rotate-180" />
                Looking for intercity buses? Go to Home
              </Link>
            </div>

            <form onSubmit={handleSubmit} noValidate aria-label="Find local buses" className="card w-full flex flex-col gap-4 border-white/80 bg-white/85 p-5 shadow-lift backdrop-blur-sm sm:p-6 lg:max-w-[390px] lg:justify-self-start">
              <div className="flex items-center justify-between rule-b pb-4">
                <span className="flex items-center gap-2 text-base font-bold text-ink"><BusMark className="h-5 w-5 text-signal" /> Find Local Buses 🧭</span>
                <Pin className="h-5 w-5 text-signal" />
              </div>

              <SelectField id="from" label="From (boarding stop) 📍" value={values.from} onChange={handleChange}>
                <option value="">Select boarding stop</option>
                {STOP_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </SelectField>

              <SelectField id="to" label="To (destination stop) 🏁" value={values.to} onChange={handleChange}>
                <option value="">Select destination stop</option>
                {STOP_NAMES.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </SelectField>

              {error && (
                <p role="alert" className="text-sm text-status-error">
                  {error}
                </p>
              )}

              <div className="flex flex-col gap-3 sm:flex-row">
                <button type="submit" className="btn-primary flex-1">
                  <Search className="h-4 w-4" />
                  Find Local Buses 🧭
                </button>
                <button type="button" onClick={swap} className="btn-outline">
                  Swap stops 🔄
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>

      {/* Results */}
      {results && (
        <section ref={resultsRef} aria-live="polite" className="scroll-mt-24 bg-paper-dim py-8 sm:py-10">
          <div className="container-page flex flex-col gap-6">
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div className="flex flex-col gap-2">
                <span className="kicker">🚌 Route matches</span>
                <h2 className="text-[1.7rem] font-bold leading-tight tracking-tight text-ink sm:text-4xl">
                  {search.type === "stops" ? `${search.from} \u2192 ${search.to}` : `Route ${search.routeId}`}
                </h2>
              </div>
              <button type="button" onClick={() => setSearch(null)} className="btn-outline">
                Clear results ✕
              </button>
            </div>

            {results.routes.length === 0 ? (
              <div className="card flex flex-col items-start gap-3 p-6">
                <p className="text-base font-semibold text-ink">No local route connects these stops.</p>
                <p className="text-sm text-ink-400">
                  Try another pair of stops, or browse the routes below to see where each one goes.
                </p>
              </div>
            ) : (
              results.routes.map((route) => (
                <RouteResults key={route.routeId} route={route} locations={locations} trackingUnavailable={trackingUnavailable} from={results.from} to={results.to} />
              ))
            )}
          </div>
        </section>
      )}

      {/* All routes */}
      <section className="py-9 sm:py-12">
        <div className="container-page flex flex-col gap-5">
          <div className="flex flex-col gap-3">
                <span className="kicker">🚌 All local routes</span>
            <h2 className="max-w-xl text-[1.7rem] font-bold leading-tight tracking-tight text-ink sm:text-4xl">
              Pick a route to see its buses 🗺️
            </h2>
                <p className="max-w-2xl text-sm text-ink-400">Route and stop lists are shown below. Bus locations appear only when a conductor device reports them.</p>
          </div>

          {!network.ready && <p className="text-sm text-ink-400" role="status">Loading local routes…</p>}
          {network.error && <p className="text-sm text-status-error" role="alert">{network.error}</p>}
          {network.ready && !network.error && LOCAL_ROUTES.length === 0 && <p className="text-sm text-ink-400">No local routes are published yet.</p>}
          <ul className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {LOCAL_ROUTES.map((route) => {
              return (
                <li key={route.routeId} className="card relative isolate flex flex-col gap-4 overflow-hidden bg-white/95 p-5 sm:p-6">
                  <RouteScenery />
                  <div className="relative z-10 flex items-start gap-4">
                    <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-navy to-navy-dark font-mono text-2xl font-bold text-white shadow-sm">
                      {route.name}
                    </span>
                    <div className="flex min-w-0 flex-col gap-1">
                      <h3 className="text-lg font-bold leading-snug text-ink">{getRouteSummary(route)}</h3>
                      <p className="text-sm text-ink-400">
                        {route.stops.length} stops listed
                      </p>
                    </div>
                  </div>
                  <p className="relative z-10 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-400">
                    <RouteIcon className="h-4 w-4 shrink-0 text-signal" />
                    {route.stops.map((s) => s.name).join(" \u00B7 ")}
                  </p>
                  <button type="button" onClick={() => showRoute(route.routeId)} className="btn-primary relative z-10 w-full sm:w-fit">
                    <Pin className="h-4 w-4" />
                    View buses on {route.name} 🚌
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </section>
    </>
  );
}

// All buses of one route, best match first: approaching the boarding stop by
// ETA, then buses that already passed it, then buses not running.
function RouteResults({ route, locations, trackingUnavailable, from, to }) {
  const routeBuses = getLocalBusesForRoute(route.routeId)
    .map((bus) => ({ bus, location: findLocalBusLocation(locations, bus.busNumber) }))
    .filter(({ location }) => location?.location);
  const mapMarkers = routeBuses.map(({ bus, location }) => ({
    id: bus.busId,
    latitude: location.location.latitude,
    longitude: location.location.longitude,
    title: `Bus ${bus.busNumber}`,
    subtitle: `${getRouteSummary(route)} · ${location.locationStatus === "CURRENT" ? "Live" : "Last report"}`,
    badge: bus.busNumber,
  }));

  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-center gap-4">
        <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-navy to-navy-dark font-mono text-xl font-bold text-white shadow-sm">
          {route.name}
        </span>
        <div className="flex min-w-0 flex-col">
          <span className="text-xs font-semibold uppercase tracking-[0.1em] text-ink-400">
            Route {route.name}
          </span>
          <span className="text-lg font-bold text-ink">{getRouteSummary(route)}</span>
        </div>
      </div>
      <p role="status" className="rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-xs leading-relaxed text-blue-900">
        {trackingUnavailable
          ? "Live bus locations could not be loaded. Route details are still available below."
          : "Live location is shown only when a conductor device reports a GPS position. No simulated ETA is displayed."}
      </p>
      {mapMarkers.length > 0 && (
        <LiveLocationMap markers={mapMarkers} heightClass="h-64 sm:h-72" />
      )}
      <ul className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {routeBuses.length === 0 ? (
          <li className="card rounded-2xl border border-blue-100 bg-white/95 p-5 text-sm leading-relaxed text-ink-400 shadow-card lg:col-span-2">
            {trackingUnavailable ? "Live location reports could not be loaded for this route." : "No live location report is currently available for this route."} Route and stop details remain available above.
          </li>
        ) : routeBuses.map(({ bus, location }) => (
          <LocalBusCard
            key={bus.busId}
            bus={bus}
            location={location}
            route={route}
            from={from}
            to={to}
          />
        ))}
      </ul>
    </div>
  );
}
