import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { Bell } from "../components/icons.jsx";
import { getCurrentUser } from "../utils/authUtils.js";
import useNotifications from "../hooks/useNotifications.js";
import {
  formatNotificationDate,
  formatNotificationTime,
  markAllAsRead,
  markAsRead,
} from "../utils/notificationUtils.js";
import { getBookingUserId } from "../utils/bookingUtils.js";
import ServerNotifications from "../components/ServerNotifications.jsx";

const FILTERS = [
  { id: "all", label: "All 📋" },
  { id: "unread", label: "Unread 🔔" },
];

const labelClass = "text-xs font-medium uppercase tracking-[0.1em] text-ink-400";

// Single passenger notification page. Reminders themselves are created by
// useNotifications (also mounted in the navbar); this page lists, filters and
// marks them read. Only reachable with a gsrtc_current_user session.
export default function Notifications() {
  const navigate = useNavigate();
  const user = getCurrentUser();
  const { items, unread } = useNotifications(getBookingUserId(user));
  const [filter, setFilter] = useState("all");

  if (!user) return <Navigate to="/login" replace />;

  const visible = filter === "unread" ? items.filter((n) => !n.read) : items;

  // Opening a notification marks it read and shows its booking on My Bookings.
  const handleOpen = (n) => {
    markAsRead(n.id, user);
    navigate("/profile/bookings", { state: { highlightPnr: n.bookingId } });
  };

  return (
    <section className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        {/* Top Header Banner matching MyBus design */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-accent-dim/80">Trip Alerts</span>
              <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">Notifications 🔔</h1>
              <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                Review booking and trip updates available to your account.
              </p>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => markAllAsRead(user)}
                disabled={unread === 0}
                className="btn-outline rounded-xl px-5 py-2.5 text-xs font-bold bg-white/10 text-white border-white/20 hover:bg-white/20 disabled:opacity-40"
              >
                ✓ Mark all as read
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-6">
          <ServerNotifications />
          <div role="tablist" aria-label="Notification filter" className="flex flex-wrap gap-x-6 gap-y-2 rule-b">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                role="tab"
                aria-selected={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`border-b-2 pb-3 text-sm font-medium transition-colors duration-200 ${
                  filter === f.id ? "border-signal text-ink" : "border-transparent text-ink-400 hover:text-ink"
                }`}
              >
                {f.label}{" "}
                <span className="font-mono tnum">({f.id === "unread" ? unread : items.length})</span>
              </button>
            ))}
          </div>

          {visible.length === 0 ? (
            <div className="flex flex-col items-start gap-3 py-6">
              <Bell className="h-6 w-6 text-ink-400" />
              <p className="text-sm text-ink-400">
                {filter === "unread" ? "You have no unread notifications." : "You have no notifications."}
              </p>
              <Link to="/profile/bookings" className="btn-outline">
                My bookings 🎟️
              </Link>
            </div>
          ) : (
            <ul className="flex flex-col gap-4">
              {visible.map((n) => (
                <li
                  key={n.id}
                  data-read={n.read}
                  className={`card p-5 sm:p-6 ${n.read ? "" : "border-ink"}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <p className={`text-base text-ink ${n.read ? "font-medium" : "font-semibold"}`}>{n.message}</p>
                    <span
                      className={`px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.1em] ${
                        n.read ? "bg-paper-dim text-ink-400" : "bg-accent text-white"
                      }`}
                    >
                      {n.read ? "Read" : "Unread"}
                    </span>
                  </div>

                  <dl className="mt-4 grid grid-cols-1 gap-x-8 gap-y-3 sm:grid-cols-2 lg:grid-cols-4">
                    <div className="flex min-w-0 flex-col gap-1">
                      <dt className={labelClass}>Bus 🚌</dt>
                      <dd className="font-mono text-sm text-ink tnum">
                        {n.busId} · {n.busNumber}
                      </dd>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <dt className={labelClass}>Route 🗺️</dt>
                      <dd className="font-mono text-sm text-ink tnum">
                        {n.from} {"\u2192"} {n.to}
                      </dd>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <dt className={labelClass}>Departure 🕒</dt>
                      <dd className="font-mono text-sm text-ink tnum">
                        {formatNotificationDate(n.journeyDate)} · {formatNotificationTime(n.departureTime)}
                      </dd>
                    </div>
                    <div className="flex min-w-0 flex-col gap-1">
                      <dt className={labelClass}>PNR 🎟️</dt>
                      <dd className="break-all font-mono text-sm text-ink tnum">{n.bookingId}</dd>
                    </div>
                  </dl>

                  <div className="mt-5 flex flex-wrap gap-3 rule-t pt-4">
                    <button type="button" onClick={() => handleOpen(n)} className="btn-primary">
                      View booking 📄
                    </button>
                    {!n.read && (
                      <button type="button" onClick={() => markAsRead(n.id, user)} className="btn-outline">
                        Mark as read ✓
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
