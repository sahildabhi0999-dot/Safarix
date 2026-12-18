import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { getCurrentConductor, logoutConductor } from "../utils/conductorAuth.js";
import { getAssignedTrips, updateAssignedTripStatus } from "../utils/conductorApi.js";
import CrowdReportCard from "../components/CrowdReportCard.jsx";
import ConductorLocationCard from "../components/ConductorLocationCard.jsx";
import ConductorChangePasswordCard from "../components/ConductorChangePasswordCard.jsx";
import { SEAT_FILTER } from "../utils/conductorSeatUtils.js";

const STATUS = { SCHEDULED: "Not Started", DELAYED: "Not Started", RUNNING: "Trip Active", COMPLETED: "Completed" };
const STATUS_STYLE = {
  "Not Started": "bg-paper-dim text-ink-400",
  "Trip Active": "bg-status-success text-paper",
  Completed: "bg-signal-dim text-signal-ink",
};
const labelClass = "text-xs font-medium uppercase tracking-[0.1em] text-ink-400";

function SummaryCard({ label, value }) {
  return (
    <div className="card flex flex-col gap-2 p-5 sm:p-6">
      <span className={labelClass}>{label}</span>
      <span className="font-mono text-2xl font-bold text-ink tnum">{value}</span>
    </div>
  );
}

function SeatSummaryLink({ label, value, scheduleId, filter }) {
  return (
    <Link
      to={`/conductor/passengers?filter=${filter}&trip=${scheduleId}`}
      className="card flex cursor-pointer flex-col gap-2 p-5 sm:p-6 transition-all duration-200 hover:border-navy hover:shadow-md"
    >
      <span className={labelClass}>{label}</span>
      <span className="font-mono text-2xl font-bold text-navy tnum">{value}</span>
      <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-accent">
        View passenger manifest →
      </span>
    </Link>
  );
}

export default function ConductorDashboard() {
  const navigate = useNavigate();
  const conductor = getCurrentConductor();
  const [trip, setTrip] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!conductor) return undefined;
    let active = true;
    getAssignedTrips()
      .then((trips) => {
        if (active) setTrip(trips.find((item) => item.bus && item.route) || null);
      })
      .catch((err) => { if (active) setError(err.message || "Unable to load assigned trip."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [conductor?.id]);

  const bus = useMemo(() => trip ? {
    busNumber: trip.bus.busNumber,
    from: trip.route.from,
    to: trip.route.to,
    departureTime: trip.departureTime,
    arrivalTime: trip.arrivalTime,
  } : null, [trip]);
  const stops = trip?.route?.stops?.length ? trip.route.stops : trip?.route ? [{ name: trip.route.from }, { name: trip.route.to }] : [];
  const status = STATUS[trip?.status] || STATUS.SCHEDULED;
  const totalSeats = Number(trip?.totalSeats) || 0;
  const availableSeats = Number(trip?.availableSeats) || 0;
  const bookedSeats = Math.max(0, totalSeats - availableSeats);

  if (!conductor) return <Navigate to="/conductor/login" replace />;

  const handleLogout = () => {
    logoutConductor();
    navigate("/conductor/login", { replace: true });
  };

  const handleTripStatus = async (nextStatus) => {
    if (!trip || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await updateAssignedTripStatus(trip.scheduleId, nextStatus);
      if (!response?.success || !response.data) throw new Error(response?.message || "Unable to update trip status.");
      setTrip(response.data);
    } catch (err) {
      setError(err.message || "Unable to update trip status.");
    } finally {
      setSaving(false);
    }
  };

  if (loading || (!trip && !error)) {
    return <section role="status" aria-live="polite" className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12 text-sm text-ink-400">{loading ? "Loading assigned trip…" : "No trip is assigned to this conductor for today."}</section>;
  }
  if (!trip) {
    return <section className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12"><p role="alert" className="text-sm text-status-error">{error}</p></section>;
  }

  const formatTime = (value) => value ? new Date(value).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true }) : "";
  const routeLabel = `${bus.from} → ${bus.to}`;
  const details = [
    ["Bus Number", bus.busNumber], ["Route", routeLabel], ["Departure", bus.departureTime], ["Arrival", bus.arrivalTime],
    ...(trip.tracking?.startTime ? [["Trip Started At", formatTime(trip.tracking.startTime)]] : []),
    ...(trip.tracking?.endTime ? [["Trip Completed At", formatTime(trip.tracking.endTime)]] : []),
  ];

  return (
    <section className="pt-20 pb-10 sm:pt-24 sm:pb-12">
      <div className="container-page flex flex-col gap-8">
        {/* Navy Header Card */}
        <div className="flex flex-col gap-6 rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light p-6 sm:p-8 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-white/10 font-mono text-2xl font-bold text-white ring-1 ring-white/20">
                {conductor.fullName?.charAt(0) || "C"}
              </div>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-200">GSRTC Conductor Operations 🧑‍✈️</span>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">{conductor.fullName}</h1>
                <p className="mt-1 text-xs text-white/75">
                  Employee ID: <span className="font-mono font-bold text-white">{conductor.employeeId}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              Conductor Logout 🚪
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4 text-xs sm:text-sm text-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-white/60">Assigned Bus 🚌:</span>
              <span className="font-mono font-bold text-white">{bus.busNumber}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white/60">Route 🗺️:</span>
              <span className="font-semibold text-white">{routeLabel}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white/60">Schedule 🕒:</span>
              <span className="font-mono text-white">{bus.departureTime} → {bus.arrivalTime}</span>
            </div>
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-status-error">{error}</p>}

        {/* Top 4 Metrics */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard label="Assigned Bus 🚌" value={bus.busNumber} />
          <SummaryCard label="Route 🗺️" value={routeLabel} />
          <SummaryCard label="Trip Status 🚦" value={status} />
          <SummaryCard label="Departure Time 🕒" value={bus.departureTime} />
        </div>

        {/* Wide 2-Column Grid */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.25fr_1fr]">
          <div className="flex flex-col gap-8">
            {/* Today's Assigned Trip */}
            <div className="card flex flex-col gap-6 p-6 sm:p-8">
              <div className="flex flex-wrap items-center justify-between gap-4 rule-b pb-4">
                <h2 className="text-xl font-bold tracking-tight text-ink">Today's Assigned Trip 📋</h2>
                <span role="status" className={`rounded-full px-3.5 py-1 text-xs font-bold uppercase tracking-[0.1em] ${STATUS_STYLE[status]}`}>
                  {status}
                </span>
              </div>
              <dl className="grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                {details.map(([label, value]) => (
                  <div key={label} className="flex flex-col gap-1">
                    <dt className={labelClass}>{label}</dt>
                    <dd className="font-mono text-base font-semibold text-ink tnum">{value}</dd>
                  </div>
                ))}
              </dl>
              {trip.status === "RUNNING" && (
                <p role="status" className="rounded-xl border border-status-success/30 bg-status-success/10 px-4 py-3 text-sm font-semibold text-status-success">
                  Trip Active{trip.tracking?.startTime ? <> — started at <span className="font-mono tnum">{formatTime(trip.tracking.startTime)}</span></> : ""}
                </p>
              )}
              {trip.status === "COMPLETED" && (
                <p role="status" className="rounded-xl border border-paper-line bg-signal-dim px-4 py-3 text-sm font-semibold text-signal-ink">
                  Trip Completed{trip.tracking?.endTime ? <> — ended at <span className="font-mono tnum">{formatTime(trip.tracking.endTime)}</span></> : ""}
                </p>
              )}
              <div className="flex flex-wrap gap-3 pt-2">
                {['SCHEDULED', 'DELAYED'].includes(trip.status) && (
                  <button
                    type="button"
                    onClick={() => handleTripStatus("RUNNING")}
                    disabled={saving}
                    className="btn-primary disabled:pointer-events-none disabled:opacity-40"
                  >
                    {saving ? "Starting…" : "🚀 Start Trip"}
                  </button>
                )}
                {trip.status === "RUNNING" && (
                  <button
                    type="button"
                    onClick={() => handleTripStatus("COMPLETED")}
                    disabled={saving}
                    className="btn-outline disabled:pointer-events-none disabled:opacity-40"
                  >
                    {saving ? "Ending…" : "🏁 End Trip"}
                  </button>
                )}
              </div>
            </div>

            {/* Seat Information Cards */}
            <div className="flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <h2 className="text-xl font-bold tracking-tight text-ink">Seat Information 💺</h2>
                <span className="text-xs text-ink-400">Click to view passenger manifest</span>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <SeatSummaryLink label="Total Seats 💺" value={totalSeats} scheduleId={trip.scheduleId} filter={SEAT_FILTER.ALL} />
                <SeatSummaryLink label="Booked Seats 👥" value={bookedSeats} scheduleId={trip.scheduleId} filter={SEAT_FILTER.BOOKED} />
                <SeatSummaryLink label="Available Seats ✨" value={availableSeats} scheduleId={trip.scheduleId} filter={SEAT_FILTER.AVAILABLE} />
              </div>
            </div>
            {trip.status === "RUNNING" && <CrowdReportCard scheduleId={trip.scheduleId} totalSeats={totalSeats} />}
            <ConductorLocationCard
              scheduleId={trip.scheduleId}
              busNumber={bus.busNumber}
              running={trip.status === "RUNNING"}
              routeLabel={routeLabel}
            />
          </div>

          {/* Right Column: Route & Stops */}
          <div className="card flex flex-col gap-6 p-6 sm:p-8">
            <div className="flex items-center justify-between rule-b pb-4">
              <h2 className="text-xl font-bold tracking-tight text-ink">Route &amp; Stops 🗺️</h2>
              <span className="font-mono text-xs font-semibold text-ink-400">{stops.length} Stops</span>
            </div>
            {stops.length ? (
              <ol className="divide-y divide-paper-line">
                {stops.map((stop, idx) => (
                  <li key={stop.id || `${stop.name}-${stop.order}`} className="flex items-center justify-between gap-4 py-3.5">
                    <div className="flex items-center gap-3">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-paper-dim font-mono text-xs font-bold text-ink-400">
                        {idx + 1}
                      </span>
                      <span className="text-sm font-semibold text-ink">{stop.name}</span>
                    </div>
                    <span className="font-mono text-xs text-ink-400">
                      {stop.order ? `Stop ${stop.order}` : "Route stop"}
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-ink-400">No route stops are configured.</p>
            )}
          </div>
        </div>

        <ConductorChangePasswordCard />
      </div>
    </section>
  );
}
