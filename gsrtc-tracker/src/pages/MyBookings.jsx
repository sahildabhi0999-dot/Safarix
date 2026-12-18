import { useEffect, useState } from "react";
import { Link, Navigate, useLocation, useSearchParams } from "react-router-dom";
import LocalTicketsPanel from "../components/local/LocalTicketsPanel.jsx";
import { getCurrentUser, getPassengerLocalTickets } from "../utils/authUtils.js";
import apiClient from "../utils/apiClient.js";
import CancelBookingButton from "../components/CancelBookingButton.jsx";

const BOOKING_PHASE = { UPCOMING: "upcoming", PAST: "past", CANCELLED: "cancelled" };

const TABS = [
  { id: BOOKING_PHASE.UPCOMING, label: "Upcoming ✨", empty: "You have no upcoming bookings." },
  { id: BOOKING_PHASE.PAST, label: "Past 🏁", empty: "You have no past bookings." },
  { id: BOOKING_PHASE.CANCELLED, label: "Cancelled ❌", empty: "You have no cancelled bookings." },
];

const PHASE_LABEL = {
  [BOOKING_PHASE.UPCOMING]: "Confirmed",
  [BOOKING_PHASE.PAST]: "Completed",
  [BOOKING_PHASE.CANCELLED]: "Cancelled",
};

const PHASE_STYLE = {
  [BOOKING_PHASE.UPCOMING]: "bg-status-success text-paper",
  [BOOKING_PHASE.PAST]: "bg-paper-dim text-ink-400",
  [BOOKING_PHASE.CANCELLED]: "border border-status-error text-status-error",
};

const labelClass = "text-xs font-medium uppercase tracking-[0.1em] text-ink-400";

// "2026-10-04" -> "4 Oct 2026" (local date, no timezone shift).
function formatJourneyDate(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// Passenger booking history comes from the authenticated backend endpoint.
export default function MyBookings() {
  // Set when arriving from a notification: the booking to point out.
  const highlightPnr = useLocation().state?.highlightPnr ?? null;
  const [user] = useState(getCurrentUser);
  const [bookings, setBookings] = useState([]);
  const [localTickets, setLocalTickets] = useState([]);
  const [localTicketsLoading, setLocalTicketsLoading] = useState(false);
  const [localTicketsError, setLocalTicketsError] = useState("");
  const [activeTab, setActiveTab] = useState(BOOKING_PHASE.UPCOMING);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  // Intercity bookings (default) vs issued Local Tickets — see ?type=local.
  const [searchParams, setSearchParams] = useSearchParams();
  const showLocal = searchParams.get("type") === "local";

  useEffect(() => {
    if (!user) return undefined;
    let active = true;
    setLoading(true);
    setError("");
    apiClient.get("/bookings/mine")
      .then((response) => { if (active) setBookings(Array.isArray(response?.data) ? response.data : []); })
      .catch((err) => { if (active) setError(err.message || "Unable to load your bookings."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id]);

  useEffect(() => {
    if (!showLocal || !user) return undefined;
    let active = true;
    setLocalTicketsLoading(true);
    setLocalTicketsError("");
    getPassengerLocalTickets()
      .then((tickets) => { if (active) setLocalTickets(tickets); })
      .catch((error) => { if (active) setLocalTicketsError(error.message || "Unable to load local tickets."); })
      .finally(() => { if (active) setLocalTicketsLoading(false); });
    return () => { active = false; };
  }, [showLocal, user?.id]);

  // Bring the highlighted booking into view once it has rendered.
  useEffect(() => {
    if (highlightPnr) document.getElementById(`booking-${highlightPnr}`)?.scrollIntoView({ block: "center" });
  }, [highlightPnr]);

  if (!user) return <Navigate to="/login" replace />;

  const now = new Date();
  const getPhase = (booking) => {
    if (booking.status === "CANCELLED") return BOOKING_PHASE.CANCELLED;
    const departure = new Date(`${booking.journeyDate}T${booking.departureTime}:00`);
    return departure >= now ? BOOKING_PHASE.UPCOMING : BOOKING_PHASE.PAST;
  };
  const byPhase = (phase) => bookings.filter((b) => getPhase(b) === phase);
  const visible = byPhase(activeTab);
  const activeTabInfo = TABS.find((t) => t.id === activeTab);

  return (
    <section className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        {/* Top Header Banner matching MyBus design */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-accent-dim/80">Travel Records 📋</span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">My Bookings 🎟️</h1>
              <p className="text-xs sm:text-sm text-blue-100 mt-0.5">Manage your active reservations, tickets, and past journeys.</p>
            </div>
            <div className="flex items-center gap-3">
              <Link to="/search" className="btn-primary rounded-xl px-5 py-2.5 text-xs font-bold bg-white text-navy hover:bg-slate-100 shadow-sm">
                + Book New Trip 🚌
              </Link>
              <Link to="/profile" className="btn-outline rounded-xl px-5 py-2.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20">
                Back to profile 👤
              </Link>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-8">

        <div role="tablist" aria-label="Ticket type" className="flex gap-3">
          <button
            type="button"
            role="tab"
            aria-selected={!showLocal}
            onClick={() => setSearchParams({}, { replace: true })}
            className={showLocal ? "btn-outline flex-1 sm:flex-none" : "btn-primary flex-1 sm:flex-none"}
          >
            Intercity 🚌
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={showLocal}
            onClick={() => setSearchParams({ type: "local" }, { replace: true })}
            className={showLocal ? "btn-primary flex-1 sm:flex-none" : "btn-outline flex-1 sm:flex-none"}
          >
            Local Tickets 🎫 <span className="font-mono tnum">({localTickets.length})</span>
          </button>
        </div>

        {showLocal && <LocalTicketsPanel tickets={localTickets} loading={localTicketsLoading} error={localTicketsError} />}

        <div className={`flex flex-col gap-6 ${showLocal ? "hidden" : ""}`}>
          <div role="tablist" aria-label="Booking history" className="flex flex-wrap gap-x-6 gap-y-2 rule-b">
            {TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`tab-${tab.id}`}
                aria-selected={activeTab === tab.id}
                aria-controls="bookings-panel"
                onClick={() => {
                  setActiveTab(tab.id);
                  setError("");
                }}
                className={`border-b-2 pb-3 text-sm font-medium transition-colors duration-200 ${
                  activeTab === tab.id
                    ? "border-signal text-ink"
                    : "border-transparent text-ink-400 hover:text-ink"
                }`}
              >
                {tab.label} <span className="font-mono tnum">({byPhase(tab.id).length})</span>
              </button>
            ))}
          </div>

          {loading && <p className="text-sm text-ink-400" aria-live="polite">Loading your bookings…</p>}
          {error && (
            <p role="alert" className="text-sm text-status-error">
              {error}
            </p>
          )}

          <div id="bookings-panel" role="tabpanel" aria-labelledby={`tab-${activeTab}`}>
            {!loading && !error && visible.length === 0 ? (
              <div className="flex flex-col items-start gap-3 py-6">
                <p className="text-sm text-ink-400">{activeTabInfo.empty}</p>
                {activeTab === BOOKING_PHASE.UPCOMING && (
                  <Link to="/search" className="btn-primary">
                    Search buses 🔍
                  </Link>
                )}
              </div>
            ) : !loading && !error ? (
              <ul className="flex flex-col gap-4">
                {visible.map((booking) => (
                  <BookingCard
                    key={booking.pnr}
                    booking={booking}
                    phase={activeTab}
                    highlighted={booking.pnr === highlightPnr}
                    onCancelled={(update) => setBookings((rows) => rows.map((row) => (row.id === booking.id ? { ...row, status: "CANCELLED", cancelledAt: update?.cancelledAt || new Date().toISOString(), refund: update?.refund || null } : row)))}
                  />
                ))}
              </ul>
            ) : null}
          </div>
        </div>
       </div>
      </div>
    </section>
  );
}

function BookingCard({ booking, phase, highlighted, onCancelled }) {
  return (
    <li
      id={`booking-${booking.pnr}`}
      aria-current={highlighted ? "true" : undefined}
      className={`card p-6 sm:p-7 rounded-3xl border border-paper-line bg-white shadow-sm transition-all hover:shadow-md ${highlighted ? "border-2 border-signal ring-2 ring-signal/20" : ""}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-paper-line">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-2xl bg-signal-dim text-signal font-bold flex items-center justify-center text-xs">
            ST
          </div>
          <div>
            <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400">PNR / Reservation 🎫</span>
            <p className="font-mono text-base font-bold text-ink tnum">{booking.pnr}</p>
          </div>
        </div>

        <span className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider ${["PENDING", "EXPIRED"].includes(booking.status) ? "border border-paper-line text-ink-400 bg-paper-dim" : PHASE_STYLE[phase]}`}>
          {booking.status === "EXPIRED" ? "Expired · unpaid" : booking.status === "PENDING" ? (booking.bookingMode === "LOCAL_DEMO" ? "Local demo · unpaid" : booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= new Date() ? "Hold expired · unpaid" : "Pending · unpaid") : PHASE_LABEL[phase]}
        </span>
      </div>

      <div className="py-5 grid grid-cols-1 sm:grid-cols-3 gap-4 items-center">
        <div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Departure Depot 🕒</span>
          <p className="font-mono text-lg font-bold text-ink mt-0.5">{booking.departureTime}</p>
          <p className="text-xs font-semibold text-ink-600 truncate">{booking.from}</p>
          <span className="text-[11px] text-ink-400">{booking.boardingPoint}</span>
        </div>

        <div className="flex flex-col items-center justify-center text-center">
          <span className="text-xs font-bold text-signal bg-signal-dim px-3 py-1 rounded-full mb-1">
            {formatJourneyDate(booking.journeyDate)}
          </span>
          <div className="flex items-center gap-1 w-24">
            <div className="h-1.5 w-1.5 rounded-full bg-signal" />
            <div className="h-[1px] flex-1 border-t border-dashed border-signal/40" />
            <div className="h-1.5 w-1.5 rounded-full bg-signal" />
          </div>
          <span className="text-[10px] font-medium text-ink-400 mt-1">{booking.busNumber}</span>
        </div>

        <div className="sm:text-right">
          <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Arrival Terminal 🏁</span>
          <p className="font-mono text-lg font-bold text-ink mt-0.5">{booking.arrivalTime || "—"}</p>
          <p className="text-xs font-semibold text-ink-600 truncate">{booking.to}</p>
          <span className="text-[11px] text-ink-400">{booking.destination || booking.to}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-paper-line text-xs">
        <div className="flex items-center gap-4">
          <div>
            <span className="text-ink-400">Seat(s) 💺: </span>
            <span className="font-mono font-bold text-signal">{[...(booking.seats || [])].sort().join(", ") || "—"}</span>
          </div>
          {booking.ticketReference && (
            <div>
              <span className="text-ink-400">Pass 🎫: </span>
              <span className="font-mono font-bold text-emerald-700">{booking.ticketReference}</span>
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          {booking.busId && (
            <Link
              to={`/bus/${booking.busId}/track`}
              className="btn-outline rounded-xl px-4 py-2 text-xs font-bold"
            >
              Track Bus 📡
            </Link>
          )}
          <Link
            to={`/profile/bookings/${booking.id}`}
            className="btn-primary rounded-xl px-4 py-2 text-xs font-bold shadow-xs"
          >
            View Details 📄
          </Link>
        </div>
      </div>

      {phase === BOOKING_PHASE.UPCOMING && (
        <CancelBookingButton booking={booking} onCancelled={onCancelled} className="pt-3" />
      )}

      {phase === BOOKING_PHASE.CANCELLED && booking.cancelledAt && (
        <p className="pt-3 text-[11px] text-ink-400">
          Cancelled on {new Date(booking.cancelledAt).toLocaleString("en-IN")}
          {booking.refund && booking.refund.amount > 0 ? ` · Refund ₹${booking.refund.amount} (${String(booking.refund.status).toLowerCase()})` : ""}
        </p>
      )}
    </li>
  );
}
