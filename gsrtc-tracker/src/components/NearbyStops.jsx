import { Link } from "react-router-dom";
import { useLocalNetwork } from "../utils/localNetworkApi.js";
import { ArrowUpRight, BusMark, Route as RouteIcon } from "./icons.jsx";
import { LOCAL_ROUTES, getRouteSummary } from "../data/localRoutes.js";

export default function NearbyStops() {
  useLocalNetwork();
  const routes = LOCAL_ROUTES.slice(0, 4);
  if (routes.length === 0) return null;

  return (
    <section className="container-page py-8 sm:py-10 lg:px-6">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="kicker">🗺️ Local bus network</span>
          <h2 className="mt-1 text-xl font-extrabold text-ink sm:text-2xl">Explore local routes 🚌</h2>
          <p className="mt-1 text-sm text-ink-400">Browse route and stop details available in Safarix.</p>
        </div>
        <Link to="/local-bus" className="inline-flex min-h-10 items-center gap-1 text-xs font-bold text-signal hover:underline">Browse local buses 🧭 <ArrowUpRight className="h-4 w-4" /></Link>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {routes.map((route) => (
          <Link key={route.routeId} to="/local-bus" className="group flex min-h-[136px] flex-col rounded-2xl border border-blue-100 bg-white/95 p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-card">
            <div className="flex items-center justify-between">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-navy to-blue-700 font-mono text-sm font-bold text-white">{route.name}</span>
              <BusMark className="h-5 w-5 text-signal" />
            </div>
            <h3 className="mt-3 text-sm font-bold text-ink">{getRouteSummary(route)}</h3>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-ink-400"><RouteIcon className="h-3.5 w-3.5 text-signal" />📍 {route.stops.length} stops listed</p>
          </Link>
        ))}
      </div>
    </section>
  );
}
