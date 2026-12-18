import { useEffect, useMemo, useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { SelectField, TextField } from "../components/FormControls.jsx";
import LocalStatusBadge from "../components/local/LocalStatusBadge.jsx";
import LocalTicketCard from "../components/local/LocalTicketCard.jsx";
import ConductorLocationCard from "../components/ConductorLocationCard.jsx";
import ConductorChangePasswordCard from "../components/ConductorChangePasswordCard.jsx";
import { getCurrentLocalConductor, logoutLocalConductor } from "../utils/localConductorAuth.js";
import { createLocalTicket, getAssignedTrips, getLocalTickets, updateAssignedTripStatus } from "../utils/conductorApi.js";
import { formatTicketTime } from "../utils/localTicketUtils.js";

const labelClass = "text-xs font-medium uppercase tracking-[0.1em] text-ink-400";
const END_REASONS = ["Vehicle problem", "Traffic / road issue", "Emergency", "Route obstruction", "Passenger issue", "Other"];
const statusLabel = (status) => status === "RUNNING" ? "Active" : status === "COMPLETED" ? "Trip Completed" : "Not Started";

function Summary({ label, value }) {
  return (
    <div className="card flex flex-col gap-2 p-5 sm:p-6">
      <span className={labelClass}>{label}</span>
      <span className="break-words font-mono text-xl font-bold text-ink tnum">{value}</span>
    </div>
  );
}

export default function LocalConductorDashboard() {
  const navigate = useNavigate();
  const conductor = getCurrentLocalConductor();
  const [trip, setTrip] = useState(null);
  const [tickets, setTickets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ from: "", to: "", passenger: "" });
  const [error, setError] = useState("");
  const [issued, setIssued] = useState(null);
  const [ending, setEnding] = useState(false);
  const [endReason, setEndReason] = useState("");
  const [endOther, setEndOther] = useState("");
  const [endError, setEndError] = useState("");

  useEffect(() => {
    if (!conductor) return undefined;
    let active = true;
    (async () => {
      const assignedTrips = await getAssignedTrips();
      const assigned = assignedTrips.find((item) => item.bus && item.route);
      if (active) setTrip(assigned || null);
      const localTickets = await getLocalTickets();
      if (active) setTickets(localTickets);
    })()
      .catch((err) => { if (active) setError(err.message || "Unable to load local conductor data."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [conductor?.id]);

  const stops = trip?.route?.stops || [];
  const bus = trip?.bus;
  const route = trip?.route;
  const running = trip?.status === "RUNNING";
  const fromIndex = stops.findIndex((stop) => stop.name === form.from);
  const toOptions = fromIndex < 0 ? [] : stops.slice(fromIndex + 1);
  const fare = useMemo(() => {
    if (!form.from || !form.to) return null;
    const fromStop = stops.find((stop) => stop.name === form.from);
    const toStop = stops.find((stop) => stop.name === form.to);
    const result = Number(toStop?.fareFromSource) - Number(fromStop?.fareFromSource);
    return Number.isFinite(result) && result > 0 ? result : null;
  }, [stops, form.from, form.to]);

  if (!conductor) return <Navigate to="/local-conductor/login" replace />;
  const handleLogout = () => { logoutLocalConductor(); navigate("/local-conductor/login", { replace: true }); };

  const handleTripStatus = async (status, reason = "") => {
    if (!trip || saving) return;
    setSaving(true);
    setError("");
    try {
      const response = await updateAssignedTripStatus(trip.scheduleId, status, reason);
      if (!response?.success || !response.data) throw new Error(response?.message || "Unable to update trip status.");
      setTrip(response.data);
      setEnding(false);
      setEndReason("");
      setEndOther("");
    } catch (err) {
      setError(err.message || "Unable to update trip status.");
    } finally {
      setSaving(false);
    }
  };

  const handleFormChange = (event) => {
    const { name, value } = event.target;
    setForm((previous) => ({ ...previous, [name]: value, ...(name === "from" ? { to: "" } : {}) }));
    setError("");
  };

  const handleIssue = async (event) => {
    event.preventDefault();
    if (!trip || !running) return setError("Tickets can be issued while the trip is active.");
    if (!form.from || !form.to) return setError("Select a boarding stop and destination.");
    if (fare === null) return setError("Fare data is not configured for these route stops.");
    setSaving(true);
    setError("");
    try {
      const response = await createLocalTicket({ scheduleId: trip.scheduleId, from: form.from, to: form.to, passengerIdentifier: form.passenger.trim() });
      if (!response?.success || !response.data) throw new Error(response?.message || "Unable to issue ticket.");
      setIssued(response.data);
      setTickets((previous) => [response.data, ...previous]);
      setForm({ from: "", to: "", passenger: "" });
    } catch (err) {
      setError(err.message || "Unable to issue ticket.");
    } finally {
      setSaving(false);
    }
  };

  const confirmEnd = () => {
    const reason = endReason === "Other" ? endOther.trim() : endReason;
    if (endReason === "Other" && !reason) return setEndError("Please explain the reason.");
    void handleTripStatus("COMPLETED", reason ? (endReason === "Other" ? `Other: ${reason}` : reason) : "");
  };

  if (loading) return <section role="status" className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12 text-sm text-ink-400">Loading assigned trip…</section>;
  if (!trip || !bus || !route) {
    return (
      <section className="pt-20 pb-10 sm:pt-24 sm:pb-12">
        <div className="container-page flex max-w-3xl flex-col gap-6">
          <div className="flex flex-col gap-4">
            <h1 className="text-3xl font-bold text-ink">No trip assigned</h1>
            <p role={error ? "alert" : "status"} className={error ? "text-sm text-status-error" : "text-ink-400"}>
              {error || "No local schedule is assigned to this conductor for today."}
            </p>
            <button type="button" onClick={handleLogout} className="btn-outline w-fit">Local Conductor Logout</button>
          </div>
          <ConductorChangePasswordCard />
        </div>
      </section>
    );
  }

  return (
    <section className="pt-20 pb-10 sm:pt-24 sm:pb-12">
      <div className="container-page flex flex-col gap-8">
        {/* Navy Header Card */}
        <div className="flex flex-col gap-6 rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light p-6 sm:p-8 text-white shadow-xl">
          <div className="flex flex-wrap items-center justify-between gap-6">
            <div className="flex items-center gap-4">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/10 font-mono text-2xl font-bold text-white ring-1 ring-white/20">
                🎫
              </span>
              <div>
                <span className="text-xs font-bold uppercase tracking-wider text-blue-200">Local Bus Conductor Portal</span>
                <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight text-white">Local Conductor Dashboard 🧑‍✈️</h1>
                <p className="mt-1 text-xs text-white/75">
                  Signed in as <span className="font-mono font-bold text-white">{conductor.employeeId}</span>
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white backdrop-blur-sm transition-colors hover:bg-white/20"
            >
              Conductor Logout
            </button>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-4 text-xs sm:text-sm text-slate-200">
            <div className="flex items-center gap-2">
              <span className="text-white/60">Bus:</span>
              <span className="font-mono font-bold text-white">{bus.busNumber}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white/60">Route:</span>
              <span className="font-semibold text-white">{route.name} ({route.from} → {route.to})</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-white/60">Date:</span>
              <span className="font-mono text-white">{trip.travelDate}</span>
            </div>
          </div>
        </div>

        {error && <p role="alert" className="text-sm text-status-error">{error}</p>}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Summary label="Assigned bus 🚌" value={bus.busNumber} />
          <Summary label="Route 🗺️" value={`${route.name} (${route.from} → ${route.to})`} />
          <Summary label="Route stops 📍" value={`${stops.length} stops`} />
          <Summary label="Trip date 📅" value={trip.travelDate} />
        </div>

        {/* Trip Status & Location Sharing */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card flex flex-col justify-between gap-5 p-6 sm:p-8">
            <div className="flex items-center justify-between rule-b pb-4">
              <div className="flex flex-col gap-1">
                <span className={labelClass}>Trip status 🚦</span>
                <span className="text-lg font-bold text-ink">{statusLabel(trip.status)}</span>
              </div>
              <LocalStatusBadge tripStatus={statusLabel(trip.status)} label={statusLabel(trip.status)} />
            </div>
            <div className="flex flex-wrap gap-3">
              {["SCHEDULED", "DELAYED"].includes(trip.status) && (
                <button
                  type="button"
                  onClick={() => void handleTripStatus("RUNNING")}
                  disabled={saving}
                  className="btn-primary disabled:opacity-40"
                >
                  {saving ? "Starting…" : "🚀 Start Trip"}
                </button>
              )}
              {running && (
                <button
                  type="button"
                  onClick={() => setEnding(true)}
                  disabled={saving || ending}
                  className="btn-outline disabled:opacity-40"
                >
                  🏁 End Trip
                </button>
              )}
            </div>

            {ending && running && (
              <div role="group" aria-labelledby="end-trip-title" className="mt-4 flex flex-col gap-4 rounded-2xl border border-paper-line bg-paper-dim p-5">
                <h3 id="end-trip-title" className="text-xs font-bold uppercase tracking-wider text-ink">
                  End trip (optional reason)
                </h3>
                <SelectField
                  id="endReason"
                  label="Reason"
                  value={endReason}
                  onChange={(e) => { setEndReason(e.target.value); setEndError(""); }}
                >
                  <option value="">Normal completion</option>
                  {END_REASONS.map((reason) => (
                    <option key={reason} value={reason}>{reason}</option>
                  ))}
                </SelectField>
                {endReason === "Other" && (
                  <TextField
                    id="endOther"
                    label="Explain"
                    value={endOther}
                    onChange={(e) => { setEndOther(e.target.value); setEndError(""); }}
                  />
                )}
                {endError && <p role="alert" className="text-xs text-status-error">{endError}</p>}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <button type="button" onClick={() => setEnding(false)} className="btn-outline flex-1">
                    Cancel
                  </button>
                  <button type="button" onClick={confirmEnd} disabled={saving} className="btn-danger flex-1">
                    {saving ? "Ending…" : "Confirm End Trip 🏁"}
                  </button>
                </div>
              </div>
            )}

            {trip.tracking?.earlyEndReason && (
              <div className="rounded-xl border border-paper-line bg-paper-dim p-4 text-xs text-ink-500">
                <p className="font-bold text-ink">Trip ended early</p>
                <p>Reason: {trip.tracking.earlyEndReason}</p>
                {trip.tracking.endTime && <p>Ended at {formatTicketTime(trip.tracking.endTime)}</p>}
              </div>
            )}
          </div>

          <ConductorLocationCard
            scheduleId={trip.scheduleId}
            busNumber={bus.busNumber}
            running={running}
            routeLabel={`${route.name} (${route.from} → ${route.to})`}
          />
        </div>

        {/* Route & Stops */}
        <div className="card flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex items-center justify-between rule-b pb-4">
            <h2 className="text-xl font-bold tracking-tight text-ink">Route &amp; Stops 🗺️</h2>
            <span className="font-mono text-xs text-ink-400">{stops.length} Stops</span>
          </div>
          {stops.length ? (
            <ol className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {stops.map((stop, idx) => (
                <li key={stop.id} className="flex items-center justify-between gap-2 rounded-xl border border-paper-line bg-paper-dim px-4 py-3">
                  <div className="flex items-center gap-2">
                    <span className="flex h-5 w-5 items-center justify-center rounded-full bg-paper font-mono text-[10px] font-bold text-ink-400">
                      {idx + 1}
                    </span>
                    <span className="text-sm font-semibold text-ink">{stop.name}</span>
                  </div>
                  <span className="font-mono text-xs text-ink-400">
                    {stop.fareFromSource ? `₹${stop.fareFromSource}` : `Stop ${stop.order}`}
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="text-sm text-ink-400">No route stops are configured.</p>
          )}
        </div>

        {/* Issue Ticket & Recent Tickets */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1fr_1.1fr]">
          <form onSubmit={handleIssue} noValidate aria-label="Issue local ticket" className="card flex flex-col gap-6 p-6 sm:p-8">
            <div className="flex flex-col gap-1 rule-b pb-4">
              <h2 className="text-base font-bold text-ink">Issue Local Ticket 🎟️</h2>
              <p className="text-xs text-ink-400">Issue when the passenger boards. No pre-booking, no seat selection.</p>
            </div>
            <SelectField id="from" label="Boarding stop 📍" value={form.from} onChange={handleFormChange} disabled={!running}>
              <option value="">Select</option>
              {stops.slice(0, -1).map((stop) => (
                <option key={stop.id} value={stop.name}>{stop.name}</option>
              ))}
            </SelectField>
            <SelectField id="to" label="Destination 🏁" value={form.to} onChange={handleFormChange} disabled={!running || !form.from}>
              <option value="">Select</option>
              {toOptions.map((stop) => (
                <option key={stop.id} value={stop.name}>{stop.name}</option>
              ))}
            </SelectField>
            <div className="flex items-baseline justify-between rounded-xl border border-paper-line bg-paper-dim px-5 py-4">
              <span className={labelClass}>Calculated Fare 🏷️</span>
              <span className="font-mono text-3xl font-extrabold text-navy tnum">
                {fare !== null ? `₹${fare}` : "—"}
              </span>
            </div>
            <TextField
              id="passenger"
              label="Passenger mobile or email 📱"
              optional
              placeholder="Link to a GSRTC passenger account"
              hint="Optional. If passenger has an account, ticket appears in their Local Tickets."
              value={form.passenger}
              onChange={handleFormChange}
              disabled={!running}
            />
            {error && <p role="alert" className="text-sm text-status-error">{error}</p>}
            <button
              type="submit"
              disabled={!running || saving}
              className="btn-primary w-full disabled:cursor-not-allowed disabled:opacity-40"
            >
              {saving ? "Issuing…" : "🎟️ Issue Ticket"}
            </button>
          </form>

          <div className="flex flex-col gap-6">
            {issued ? (
              <div className="flex flex-col gap-3">
                <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink-400">Last Ticket Issued 🎫</h2>
                <LocalTicketCard ticket={issued} highlighted />
              </div>
            ) : (
              <div className="card flex flex-col gap-2 p-6 text-sm text-ink-400">
                <p className="font-bold text-ink">No ticket issued in this session</p>
                <p>Tickets issued through this dashboard will appear here immediately.</p>
              </div>
            )}

            <div className="card flex flex-col gap-4 p-6 sm:p-8">
              <div className="flex items-center justify-between rule-b pb-4">
                <h3 className="text-base font-bold text-ink">
                  Recent Tickets on this Bus 🎟️
                </h3>
                <span className="font-mono text-xs font-bold text-navy">
                  {tickets.length} total
                </span>
              </div>
              {tickets.length === 0 ? (
                <p className="text-sm text-ink-400">No tickets issued yet.</p>
              ) : (
                <ul className="divide-y divide-paper-line">
                  {tickets.slice(0, 6).map((ticket) => (
                    <li key={ticket.ticketId} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                      <div className="flex flex-col">
                        <span className="font-mono font-bold text-ink tnum">{ticket.ticketId}</span>
                        <span className="text-xs text-ink-400">{ticket.from} → {ticket.to}</span>
                      </div>
                      <span className="font-mono font-semibold text-navy tnum">
                        ₹{ticket.fare} · <span className="text-xs text-ink-400">{formatTicketTime(ticket.issuedAt)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>

        <ConductorChangePasswordCard />
      </div>
    </section>
  );
}
