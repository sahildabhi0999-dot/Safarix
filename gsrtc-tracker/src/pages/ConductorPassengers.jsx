import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { getCurrentConductor } from "../utils/conductorAuth.js";
import { getAssignedTripPassengers, getAssignedTrips } from "../utils/conductorApi.js";
import { SEAT_FILTER, normalizeSeatFilter } from "../utils/conductorSeatUtils.js";

const FILTERS = [
  { id: SEAT_FILTER.ALL, label: "All Seats 💺" },
  { id: SEAT_FILTER.BOOKED, label: "Booked Seats 👥" },
  { id: SEAT_FILTER.AVAILABLE, label: "Available Seats ✨" },
];
const thClass = "px-4 py-3 text-left text-xs font-medium uppercase tracking-[0.1em] text-ink-400";
const tdClass = "px-4 py-3 text-sm text-ink";

export default function ConductorPassengers() {
  const [searchParams, setSearchParams] = useSearchParams();
  const conductor = getCurrentConductor();
  const filter = normalizeSeatFilter(searchParams.get("filter"));
  const [trip, setTrip] = useState(null);
  const [manifest, setManifest] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestedTrip = searchParams.get("trip");

  useEffect(() => {
    if (!conductor) return undefined;
    let active = true;
    (async () => {
      const trips = await getAssignedTrips();
      const selected = trips.find((item) => item.scheduleId === requestedTrip) || trips.find((item) => item.bus && item.route);
      if (!selected) {
        if (active) { setTrip(null); setManifest(null); }
        return;
      }
      const result = await getAssignedTripPassengers(selected.scheduleId);
      if (active) { setTrip(selected); setManifest(result); }
    })()
      .catch((err) => { if (active) setError(err.message || "Unable to load passenger manifest."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [conductor?.id, requestedTrip]);

  const rows = useMemo(() => (manifest?.data || []).filter((seat) =>
    filter === SEAT_FILTER.BOOKED ? seat.booked : filter === SEAT_FILTER.AVAILABLE ? seat.available : true
  ), [manifest, filter]);

  if (!conductor) return <Navigate to="/conductor/login" replace />;
  if (loading) return <section role="status" className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12 text-sm text-ink-400">Loading passenger manifest…</section>;
  if (error || !trip || !manifest) {
    return <section className="pt-20 pb-10 sm:pt-24 sm:pb-12"><div className="container-page flex flex-col items-start gap-6"><p role={error ? "alert" : "status"} className={error ? "text-sm text-status-error" : "text-sm text-ink-400"}>{error || "No assigned trip or passenger manifest is available for today."}</p><Link to="/conductor/dashboard" className="btn-outline">Back to dashboard 🧑‍✈️</Link></div></section>;
  }

  const activeLabel = FILTERS.find((item) => item.id === filter).label;
  const counts = { [SEAT_FILTER.ALL]: manifest.total, [SEAT_FILTER.BOOKED]: manifest.booked, [SEAT_FILTER.AVAILABLE]: manifest.available };

  return (
    <section className="pt-20 pb-10 sm:pt-24 sm:pb-12">
      <div className="container-page flex flex-col gap-8">
        {/* Navy Header Card */}
        <div className="flex flex-col gap-6 rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light p-6 sm:p-8 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 font-mono text-2xl font-bold text-white ring-1 ring-white/20">
                🪑
              </span>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-200">Passenger &amp; Seat Manifest</span>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">{activeLabel}</h1>
                <p className="mt-1 text-xs text-white/75">
                  Bus: <span className="font-mono font-bold text-white">{trip.bus.busNumber}</span> · Route: {trip.route.from} → {trip.route.to}
                </p>
              </div>
            </div>
            <Link
              to="/conductor/dashboard"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              Back to dashboard 🧑‍✈️
            </Link>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4 text-xs sm:text-sm text-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-white/60">Total Manifest:</span>
              <span className="font-mono font-bold text-white">{manifest.total} Seats</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white/60">Occupied:</span>
              <span className="font-mono font-bold text-white">{manifest.booked} Booked</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white/60">Vacant:</span>
              <span className="font-mono font-bold text-white">{manifest.available} Available</span>
            </div>
          </div>
        </div>

        {/* Manifest Table Card */}
        <div className="card flex flex-col gap-6 p-6 sm:p-8">
          <div role="tablist" aria-label="Seat filter" className="flex flex-wrap gap-2 rule-b pb-4">
            {FILTERS.map((item) => {
              const active = filter === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() =>
                    setSearchParams(
                      { filter: item.id, ...(trip ? { trip: trip.scheduleId } : {}) },
                      { replace: true }
                    )
                  }
                  className={`rounded-xl px-4 py-2.5 text-xs font-bold transition-all duration-200 ${
                    active
                      ? "bg-navy text-white shadow-sm"
                      : "border border-paper-line bg-paper text-ink-400 hover:border-navy/40 hover:text-ink"
                  }`}
                >
                  {item.label} <span className="font-mono tnum">({counts[item.id]})</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <p className="text-sm font-medium text-ink-400" role="status">
              Showing <span className="font-mono font-bold text-ink tnum">{rows.length}</span> of{" "}
              <span className="font-mono font-bold text-ink tnum">{manifest.total}</span> seats
            </p>
          </div>

          {rows.length === 0 ? (
            <div className="rounded-2xl border border-paper-line bg-paper-dim py-12 text-center text-sm text-ink-400">
              {filter === SEAT_FILTER.BOOKED
                ? "No seats are booked on this trip."
                : "No seats are available on this trip."}
            </div>
          ) : (
            <div className="overflow-x-auto rounded-2xl border border-paper-line">
              <table className="w-full min-w-[720px] border-collapse">
                <caption className="sr-only">Passenger and seat details for {trip.bus.busNumber}</caption>
                <thead>
                  <tr className="bg-paper-dim rule-b">
                    <th scope="col" className={thClass}>Seat 💺</th>
                    <th scope="col" className={thClass}>Passenger 👤</th>
                    <th scope="col" className={thClass}>PNR 🎟️</th>
                    <th scope="col" className={thClass}>Boarding 📍</th>
                    <th scope="col" className={thClass}>Destination 🏁</th>
                    <th scope="col" className={thClass}>Status 🚦</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-paper-line bg-white">
                  {rows.map((seat) => {
                    const passenger = seat.passenger;
                    return (
                      <tr
                        key={seat.seatNumber}
                        data-seat={seat.seatNumber}
                        data-booked={seat.booked}
                        data-held={seat.held || false}
                        className="transition-colors duration-150 hover:bg-paper-dim/60"
                      >
                        <th scope="row" className={`${tdClass} text-left font-mono font-bold text-navy tnum`}>
                          Seat {seat.seatNumber}
                        </th>
                        <td className={tdClass}>
                          {!seat.booked ? (
                            "—"
                          ) : (
                            <span className="font-semibold text-ink">
                              {passenger?.name || <span className="text-ink-400">Not on file</span>}
                            </span>
                          )}
                        </td>
                        <td className={`${tdClass} font-mono font-medium text-ink-500 tnum`}>
                          {passenger?.pnr || "—"}
                        </td>
                        <td className={tdClass}>{passenger?.boardingPoint || "—"}</td>
                        <td className={tdClass}>{passenger?.destination || "—"}</td>
                        <td className={tdClass}>
                          <span
                            className={`rounded-full px-3 py-1 text-xs font-bold uppercase tracking-[0.08em] ${
                              seat.booked
                                ? "bg-navy text-white"
                                : seat.held
                                ? "border border-signal text-signal"
                                : "border border-paper-line bg-paper-dim text-ink-400"
                            }`}
                          >
                            {seat.booked
                              ? passenger?.checkedIn
                                ? "Checked In"
                                : "Booked"
                              : seat.held
                              ? "Payment Pending"
                              : "Available"}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
