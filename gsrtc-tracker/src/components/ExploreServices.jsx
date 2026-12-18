import { Link } from "react-router-dom";
import { ArrowUpRight } from "./icons.jsx";

export default function ExploreServices() {
  return (
    <section className="container-page py-6 sm:py-8 lg:px-6">
      <div className="flex items-center justify-between mb-5">
        <div>
          <span className="kicker"><span aria-hidden="true">🚌</span> Transit Network</span>
          <h2 className="text-xl sm:text-2xl font-extrabold tracking-tight text-ink mt-0.5">Explore Services ✨</h2>
        </div>
        <Link to="/profile/bookings" className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-wider text-signal hover:underline">
          <span>🎟️ My digital tickets</span>
          <ArrowUpRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Live tracking card */}
        <Link
          to="/local-bus"
          className="card card-interactive flex flex-col justify-between p-6 sm:p-7 min-h-[190px] group transition-all duration-200 hover:border-signal"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-signal-dim text-signal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6">
                <rect x="3" y="6" width="18" height="12" rx="3" />
                <path d="M3 11h18" />
                <circle cx="7.5" cy="19.5" r="1.5" fill="currentColor" />
                <circle cx="16.5" cy="19.5" r="1.5" fill="currentColor" />
                <circle cx="12" cy="3" r="1.5" fill="currentColor" />
                <path d="M12 4.5v2" strokeLinecap="round" />
              </svg>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-signal text-white shadow-sm transition-transform duration-200 group-hover:scale-110">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-base font-bold text-ink">🚌 Local Bus Tracking</h3>
            <p className="text-xs text-ink-400 mt-0.5">Browse city routes and stop details; GPS reports appear when available.</p>
          </div>
        </Link>

        {/* Booking tour card */}
        <Link
          to="/search"
          className="card card-interactive flex flex-col justify-between p-6 sm:p-7 min-h-[190px] group transition-all duration-200 hover:border-signal"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-signal-dim text-signal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6">
                <rect x="3" y="6" width="18" height="12" rx="3" />
                <path d="M3 11h18" />
                <circle cx="7.5" cy="19.5" r="1.5" fill="currentColor" />
                <circle cx="16.5" cy="19.5" r="1.5" fill="currentColor" />
                <rect x="18" y="10" width="3" height="4" rx="1" fill="currentColor" stroke="none" />
              </svg>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-signal text-white shadow-sm transition-transform duration-200 group-hover:scale-110">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-base font-bold text-ink">🎟️ Bus Booking</h3>
            <p className="text-xs text-ink-400 mt-0.5">Gurjarnagri, Express, Volvo AC &amp; luxury Sleeper berth reservation</p>
          </div>
        </Link>

        {/* Live tracking from an intercity schedule */}
        <Link
          to="/search?from=Ahmedabad&to=Surat"
          className="card card-interactive flex flex-col justify-between p-6 sm:p-7 min-h-[190px] group transition-all duration-200 hover:border-signal"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-signal-dim text-signal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6">
                <path d="M4 19c3-6 5-8 8-8s5 2 8-6" />
                <circle cx="4" cy="19" r="2" fill="currentColor" />
                <circle cx="20" cy="5" r="2" fill="currentColor" />
              </svg>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-signal text-white shadow-sm transition-transform duration-200 group-hover:scale-110">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-base font-bold text-ink">📡 Live Bus Tracking</h3>
            <p className="text-xs text-ink-400 mt-0.5">Open a scheduled bus to review tracking details when location data is available.</p>
          </div>
        </Link>

        {/* Depot & Station Locator */}
        <Link
          to="/search"
          className="card card-interactive flex flex-col justify-between p-6 sm:p-7 min-h-[190px] group transition-all duration-200 hover:border-signal"
        >
          <div className="flex items-start justify-between">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-signal-dim text-signal">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} className="h-6 w-6">
                <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                <circle cx="12" cy="10" r="3" />
              </svg>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-signal text-white shadow-sm transition-transform duration-200 group-hover:scale-110">
              <ArrowUpRight className="h-4 w-4" />
            </div>
          </div>
          <div className="mt-4">
            <h3 className="text-base font-bold text-ink">🗺️ Route Planner</h3>
            <p className="text-xs text-ink-400 mt-0.5">Compare intercity connections, departure times, and fares.</p>
          </div>
        </Link>
      </div>
    </section>
  );
}

