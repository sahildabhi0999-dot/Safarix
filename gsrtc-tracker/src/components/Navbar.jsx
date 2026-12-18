import { useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { BusMark, Menu, Close, Pin, Bell, CuteBusLogo } from "./icons.jsx";
import useScrollPosition from "../hooks/useScrollPosition.js";
import { getCurrentConductor, logoutConductor } from "../utils/conductorAuth.js";
import { getCurrentLocalConductor, logoutLocalConductor } from "../utils/localConductorAuth.js";
import { getCurrentUser } from "../utils/authUtils.js";
import { getBookingUserId } from "../utils/bookingUtils.js";
import useNotifications from "../hooks/useNotifications.js";

const links = [
  { label: "Home", to: "/", emoji: "🏠" },
  { label: "Local Bus", to: "/local-bus", emoji: "🚌" },
  { label: "About", to: "/about", emoji: "✨" },
  { label: "Contact", to: "/contact", emoji: "💬" },
];

// Passenger account entry points — shown in the mobile menu list; on desktop
// only "Log in" is surfaced (Create account is one click away from /login).
const accountLinks = [
  { label: "Log in", to: "/login", emoji: "🔑" },
  { label: "Create account", to: "/register", emoji: "✨" },
];

// Shown instead of the passenger "Log in" / "Create account" entries while a
// passenger session (gsrtc_current_user) exists.
const profileLink = { label: "Profile", to: "/profile", emoji: "👤" };
const CONDUCTOR_PAGES = ["/conductor/dashboard", "/conductor/passengers"];
const LOCAL_CONDUCTOR_PAGES = ["/local-conductor/dashboard"];
const bookingsLink = { label: "My Bookings", to: "/profile/bookings", emoji: "🎟️" };

// Bell with unread badge — links to the single /notifications page.
function NotificationBell({ unread, onClick }) {
  return (
    <NavLink
      to="/notifications"
      onClick={onClick}
      aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
      className="relative flex h-11 w-11 items-center justify-center rounded-full text-ink-400 transition-colors duration-200 hover:bg-paper-dim hover:text-accent"
    >
      <Bell className="h-5 w-5" />
      {unread > 0 && (
        <span
          data-testid="notification-badge"
          className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-accent px-1 font-mono text-[10px] font-bold text-white tnum"
        >
          {unread}
        </span>
      )}
    </NavLink>
  );
}

export default function Navbar() {
  const [open, setOpen] = useState(false);
  const scrolled = useScrollPosition(8);
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // Passenger "Log in" is swapped for Conductor Logout only on the conductor
  // pages (dashboard + passenger/seat details) while a conductor session exists.
  const conductorSession = CONDUCTOR_PAGES.includes(pathname) && Boolean(getCurrentConductor());
  // Same idea for the separate LOCAL conductor dashboard.
  const localConductorSession =
    LOCAL_CONDUCTOR_PAGES.includes(pathname) && Boolean(getCurrentLocalConductor());
  // The passenger Profile link is never shown as logged-in UI on a conductor dashboard.
  const passengerUser = conductorSession || localConductorSession ? null : getCurrentUser();
  const passengerSession = Boolean(passengerUser);
  // Passenger-only: nothing is loaded or shown without a passenger session.
  const { unread } = useNotifications(getBookingUserId(passengerUser), pathname);
  const mobileLinks = conductorSession || localConductorSession
    ? [...links, ...accountLinks.filter((link) => link.to !== "/login")]
    : passengerSession
      ? [...links, profileLink, bookingsLink]
      : [...links, ...accountLinks];

  const handleConductorLogout = () => {
    logoutConductor();
    setOpen(false);
    navigate("/conductor/login", { replace: true });
  };

  const handleLocalConductorLogout = () => {
    logoutLocalConductor();
    setOpen(false);
    navigate("/local-conductor/login", { replace: true });
  };

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 bg-paper/90 backdrop-blur transition-shadow duration-200 print:hidden ${
        scrolled || open ? "rule-b" : "border-b border-transparent"
      }`}
    >
      <nav className="container-page flex h-[72px] items-center justify-between">
        <Link to="/" className="flex items-center gap-3 shrink-0" onClick={() => setOpen(false)}>
          <CuteBusLogo className="h-10 w-10 shadow-sm transition-transform duration-200 hover:scale-105" />
          <div className="flex flex-col">
            <span className="font-display text-xl font-extrabold tracking-tight text-ink">
              Safarix
            </span>
            <span className="text-[10px] font-semibold uppercase tracking-wider text-signal -mt-1">
              Smart Bus Transit <span aria-hidden="true">🚌</span>
            </span>
          </div>
        </Link>

        <div className="hidden md:flex items-center gap-1.5 bg-paper-dim/60 p-1.5 rounded-full border border-paper-line/80">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.to === "/"}
              className={({ isActive }) =>
                `px-4 py-1.5 text-sm font-medium rounded-full transition-all duration-200 ${
                  isActive
                    ? "bg-white text-signal shadow-sm font-semibold"
                    : "text-ink-600 hover:text-ink hover:bg-white/50"
                }`
              }
            >
              {link.label}
            </NavLink>
          ))}
        </div>

        <div className="hidden md:flex items-center gap-3">
          {passengerSession && <NotificationBell unread={unread} />}
          {conductorSession ? (
            <button
              type="button"
              onClick={handleConductorLogout}
              className="px-4 py-2 text-sm font-medium text-ink-600 transition-colors duration-200 hover:text-ink rounded-full hover:bg-paper-dim"
            >
              Conductor Logout
            </button>
          ) : localConductorSession ? (
            <button
              type="button"
              onClick={handleLocalConductorLogout}
              className="px-4 py-2 text-sm font-medium text-ink-600 transition-colors duration-200 hover:text-ink rounded-full hover:bg-paper-dim"
            >
              Local Conductor Logout
            </button>
          ) : (
            <Link
              to={passengerSession ? profileLink.to : "/login"}
              className="px-4 py-2 text-sm font-semibold text-ink-600 transition-colors duration-200 hover:text-signal rounded-full hover:bg-paper-dim"
            >
              {passengerSession ? profileLink.label : "Log in"}
            </Link>
          )}
          <Link to="/search" className="btn-primary rounded-full px-5 py-2.5 shadow-sm text-sm font-semibold">
            <Pin className="h-4 w-4" />
            🔍 Search buses
          </Link>
        </div>

        <div className="flex items-center gap-1 md:hidden">
          {passengerSession && <NotificationBell unread={unread} onClick={() => setOpen(false)} />}
          <button
            type="button"
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            onClick={() => setOpen((prev) => !prev)}
            className="flex h-11 w-11 items-center justify-center text-ink rounded-full hover:bg-paper-dim"
          >
            {open ? <Close className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </nav>

      {open && (
        <div className="md:hidden bg-paper rule-b shadow-panel">
          <div className="container-page flex flex-col py-2">
            {mobileLinks.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                end={link.to === "/"}
                onClick={() => setOpen(false)}
                className={({ isActive }) =>
                  `rule-t px-1 py-4 min-h-[44px] text-base font-medium flex items-center gap-2 ${
                    isActive ? "text-ink" : "text-ink-400"
                  }`
                }
              >
                {link.emoji && <span aria-hidden="true">{link.emoji}</span>}
                <span>{link.label}</span>
              </NavLink>
            ))}
            {conductorSession && (
              <button
                type="button"
                onClick={handleConductorLogout}
                className="rule-t px-1 py-4 min-h-[44px] text-left text-base font-medium text-ink-400 flex items-center gap-2"
              >
                <span aria-hidden="true">🚪</span>
                <span>Conductor Logout</span>
              </button>
            )}
            {localConductorSession && (
              <button
                type="button"
                onClick={handleLocalConductorLogout}
                className="rule-t px-1 py-4 min-h-[44px] text-left text-base font-medium text-ink-400 flex items-center gap-2"
              >
                <span aria-hidden="true">🚪</span>
                <span>Local Conductor Logout</span>
              </button>
            )}
            <Link to="/search" onClick={() => setOpen(false)} className="btn-primary mt-4 mb-4 w-full">
              <Pin className="h-4 w-4" />
              🔍 Search buses
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
