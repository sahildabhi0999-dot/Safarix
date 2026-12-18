import { Link } from "react-router-dom";
import { Arrow, BusMark, Route as RouteIcon, Clock, ArrowUpRight } from "./icons.jsx";
import { formatDuration } from "../utils/durationUtils.js";
import { useSearchMeta } from "../utils/searchMetaApi.js";

function todayISO() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

export default function PopularRoutes() {
  const { popularRoutes, loading, error } = useSearchMeta();
  if (!loading && !error && popularRoutes.length === 0) return null;
  const firstRoute = popularRoutes[0];
  return (
    <section className="container-page py-9 sm:py-12">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="kicker"><span aria-hidden="true">🗺️</span> Route listings</span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Intercity routes to explore 🛣️
          </h2>
          <p className="mt-1 text-sm text-ink-400">
            Explore route pairs and service details currently listed in Safarix.
          </p>
        </div>
        <Link
          to={firstRoute ? `/search?${new URLSearchParams({ from: firstRoute.from, to: firstRoute.to }).toString()}` : "/search"}
          className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-signal hover:underline"
        >
          View all schedules 🔍 <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      {loading && <p className="text-sm text-ink-400" role="status">Loading routes…</p>}
      {error && <p className="text-sm text-status-error" role="alert">{error}</p>}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {popularRoutes.map((route) => {
          const searchParams = new URLSearchParams({
            from: route.from,
            to: route.to,
            date: todayISO(),
          });

          return (
            <article
              key={`${route.from}-${route.to}`}
              className="card card-interactive flex flex-col justify-between bg-white/95 p-5 transition-all duration-200 sm:p-6"
            >
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-paper-line pb-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-signal-dim text-signal">
                      <BusMark className="h-4 w-4" />
                    </span>
                    <span className="text-xs font-bold text-ink-400">{route.departures} upcoming services 🚌</span>
                  </div>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-mono text-xs font-bold text-emerald-700">
                    🏷️ From ₹{route.startingFare}
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                  <div className="min-w-0">
                    <span className="block truncate text-base font-extrabold text-ink sm:text-lg">{route.from}</span>
                    <span className="text-[11px] text-ink-400">📍 Boarding city</span>
                  </div>
                  <div className="flex flex-col items-center">
                    <span className="flex items-center gap-1 text-[10px] font-bold text-signal">
                      <Clock className="h-3 w-3" /> {formatDuration(route.durationMinutes)}
                    </span>
                    <div className="my-1 flex items-center gap-1" aria-hidden="true">
                      <span className="h-1.5 w-1.5 rounded-full bg-signal" />
                      <span className="h-[2px] w-10 bg-signal/30" />
                      <span className="h-1.5 w-1.5 rounded-full bg-signal" />
                    </div>
                    <span className="text-[9px] text-ink-400">Direct route</span>
                  </div>
                  <div className="min-w-0 text-right">
                    <span className="block truncate text-base font-extrabold text-ink sm:text-lg">{route.to}</span>
                    <span className="text-[11px] text-ink-400">🏁 Destination</span>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2 rounded-xl bg-paper/80 px-3 py-2.5 text-xs">
                  <span><span className="block text-[10px] uppercase tracking-wide text-ink-400">🕒 Departs</span><strong className="font-mono text-ink">{route.firstDeparture}</strong></span>
                  <span className="text-right"><span className="block text-[10px] uppercase tracking-wide text-ink-400">🏁 Arrives</span><strong className="font-mono text-ink">{route.firstArrival || "—"}</strong></span>
                </div>
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-paper-line pt-4">
                <span className="flex items-center gap-1 text-xs font-semibold text-ink-400">
                  <RouteIcon className="h-3.5 w-3.5 text-signal" /> {route.departures} departures
                </span>
                <Link
                  to={`/search?${searchParams.toString()}`}
                  className="btn-primary min-h-[40px] rounded-xl px-4 py-2 text-xs font-bold"
                >
                  Book Bus 🎟️ <Arrow className="h-3.5 w-3.5" />
                </Link>
              </div>
            </article>
          );
        })}
      </div>
    </section>
  );
}
