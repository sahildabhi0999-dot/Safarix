import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { TextField, SelectField } from "../components/FormControls.jsx";
import { Check } from "../components/icons.jsx";
import EmergencyContactsPanel from "../components/EmergencyContactsPanel.jsx";
import {
  AUTH_MESSAGES,
  GENDER_OPTIONS,
  getCurrentUser,
  getAuthToken,
  logoutUser,
  restoreCurrentUser,
  todayISO,
  updateUserProfile,
  validateProfile,
} from "../utils/authUtils.js";

// Only fields that already exist on the registered user object.
const FIELD_ORDER = ["fullName", "mobile", "email", "dob", "gender"];

const labelClass = "text-xs font-medium uppercase tracking-[0.1em] text-ink-400";

const toFormValues = (user) => ({
  fullName: user.fullName ?? "",
  mobile: user.mobile ?? "",
  email: user.email ?? "",
  dob: user.dob ?? "",
  gender: user.gender ?? "",
});

const initialsOf = (name) =>
  (name ?? "")
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join("");

// "2000-05-17" -> "17 May 2000" (parsed as a local date, so no timezone shift).
function formatDob(dob) {
  const [y, m, d] = dob.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
}

// Frontend-only demo: reads and writes localStorage via authUtils.js. Only
// reachable with a gsrtc_current_user session.
export default function Profile() {
  const navigate = useNavigate();
  const [user, setUser] = useState(getCurrentUser);
  const [restoring, setRestoring] = useState(() => Boolean(getAuthToken()));
  const [editing, setEditing] = useState(false);
  const [values, setValues] = useState(null);
  const [touched, setTouched] = useState({});
  const [submitErrors, setSubmitErrors] = useState({});
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    let active = true;
    restoreCurrentUser()
      .then((restored) => {
        if (active && restored) setUser(restored);
      })
      .finally(() => {
        if (active) setRestoring(false);
      });
    return () => { active = false; };
  }, []);

  if (restoring) {
    return <section role="status" aria-live="polite" className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12 text-sm text-ink-400">Loading profile…</section>;
  }
  if (!user) return <Navigate to="/login" replace />;

  const errors = values ? validateProfile(values) : {};
  const visibleErrors = {
    ...Object.fromEntries(Object.entries(errors).filter(([field]) => touched[field])),
    ...submitErrors,
  };

  const startEditing = () => {
    setValues(toFormValues(user));
    setTouched({});
    setSubmitErrors({});
    setSaved(false);
    setEditing(true);
  };

  const cancelEditing = () => {
    setEditing(false);
    setValues(null);
  };

  const handleChange = (e) => {
    const { name } = e.target;
    // Mobile accepts digits only, capped at 10 — same as the register form.
    const value = name === "mobile" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value;
    setValues((prev) => ({ ...prev, [name]: value }));
    setSubmitErrors((prev) => (Object.keys(prev).length ? {} : prev));
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setTouched(Object.fromEntries(FIELD_ORDER.map((field) => [field, true])));

    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    let result;
    try {
      result = await updateUserProfile(user.email, values);
    } catch {
      result = { ok: false, errors: { form: AUTH_MESSAGES.generic } };
    }

    if (!result.ok) {
      setSubmitErrors(result.errors);
      const firstField = FIELD_ORDER.find((field) => result.errors[field]);
      if (firstField) document.getElementById(firstField)?.focus();
      return;
    }

    setUser(result.user);
    setEditing(false);
    setValues(null);
    setSaved(true);
  };

  const handleLogout = () => {
    logoutUser();
    navigate("/login", { replace: true });
  };

  const fieldProps = (name) => ({
    id: name,
    value: values[name],
    error: visibleErrors[name],
    onChange: handleChange,
    onBlur: handleBlur,
  });

  // Display rows — date of birth and gender appear only when stored.
  const details = [
    ["Full Name", user.fullName],
    ["Mobile Number", user.mobile ? `+91 ${user.mobile}` : ""],
    ["Email", user.email],
    ["Date of Birth", user.dob ? formatDob(user.dob) : ""],
    ["Gender", user.gender],
  ].filter(([, value]) => value);

  return (
    <section className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        {/* Top Header Banner matching MyBus design */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <span
                aria-hidden="true"
                className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-white/15 font-display text-2xl font-extrabold text-white ring-2 ring-white/20 backdrop-blur"
              >
                {initialsOf(user.fullName)}
              </span>
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-accent-dim/80">Account Dashboard 👤</span>
                <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white">{user.fullName}</h1>
                <p className="text-xs sm:text-sm text-blue-100">{user.email}</p>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="px-3.5 py-1.5 rounded-full bg-white/15 text-white border border-white/20 text-xs font-bold font-mono">
                👛 Wallet: ₹ {Number(user.walletBalance ?? 0).toLocaleString("en-IN")}
              </span>
              <span className="px-3.5 py-1.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/30 text-xs font-semibold">
                ✓ Active Passenger
              </span>
            </div>
          </div>
        </div>

        {/* 2-Column Dashboard Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-8 items-start">
          {/* Left Column: Account Navigation & Quick Actions */}
          <div className="space-y-6">
            <div className="card p-6 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h3 className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-4">Quick Navigation 🧭</h3>
              <nav className="flex flex-col gap-1.5">
                <Link
                  to="/profile"
                  className="flex items-center justify-between p-3 rounded-xl bg-signal-dim text-signal font-bold text-xs"
                >
                  <span>Personal Details 👤</span>
                  <span>→</span>
                </Link>
                <Link
                  to="/profile/bookings"
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-paper-dim text-ink-600 font-semibold text-xs transition-colors"
                >
                  <span>My Bookings 🎟️</span>
                  <span>→</span>
                </Link>
                <Link
                  to="/notifications"
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-paper-dim text-ink-600 font-semibold text-xs transition-colors"
                >
                  <span>Trip Alerts & Notifications 🔔</span>
                  <span>→</span>
                </Link>
                <Link
                  to="/contact"
                  className="flex items-center justify-between p-3 rounded-xl hover:bg-paper-dim text-ink-600 font-semibold text-xs transition-colors"
                >
                  <span>Help & Support 💬</span>
                  <span>→</span>
                </Link>
              </nav>

              <div className="mt-6 pt-5 border-t border-paper-line">
                <button
                  type="button"
                  onClick={handleLogout}
                  className="btn-danger w-full rounded-xl py-3 text-xs font-bold"
                >
                  🚪 Logout from Account
                </button>
              </div>
            </div>

            <EmergencyContactsPanel />
          </div>

          {/* Right Column: Personal Information & Form */}
          <div className="space-y-6">
            <div className="card p-6 sm:p-8 rounded-3xl bg-white border border-paper-line shadow-sm">
              <div className="flex items-center justify-between pb-6 border-b border-paper-line">
                <div>
                  <h2 className="text-lg font-bold text-ink">Personal Details 👤</h2>
                  <p className="text-xs text-ink-400 mt-0.5">Manage your contact information and identity records.</p>
                </div>
                {!editing && (
                  <button
                    type="button"
                    onClick={startEditing}
                    className="btn-primary rounded-xl px-5 py-2.5 text-xs font-bold shadow-sm"
                  >
                    ✏️ Edit details
                  </button>
                )}
              </div>

              {saved && !editing && (
                <div role="status" className="mt-6 flex items-center gap-3 p-4 rounded-2xl bg-emerald-50 border border-emerald-200">
                  <Check className="h-5 w-5 shrink-0 text-emerald-600" />
                  <p className="text-xs font-bold text-emerald-800">Your profile details have been successfully saved.</p>
                </div>
              )}

              {editing ? (
                <form onSubmit={handleSubmit} noValidate aria-label="Edit profile" className="flex flex-col gap-6 pt-6">
                  <fieldset className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2">
                    <legend className="sr-only">Account information</legend>

                    <TextField
                      {...fieldProps("fullName")}
                      label="Full name 📝"
                      type="text"
                      required
                      autoComplete="name"
                      className="sm:col-span-2"
                    />
                    <TextField
                      {...fieldProps("mobile")}
                      label="Mobile number 📞"
                      type="tel"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      autoComplete="tel-national"
                      prefix="+91"
                    />
                    <TextField {...fieldProps("email")} label="Email address 📧" type="email" required autoComplete="email" />
                    <TextField
                      {...fieldProps("dob")}
                      label="Date of birth 🎂"
                      optional
                      type="date"
                      min="1900-01-01"
                      max={todayISO()}
                      autoComplete="bday"
                    />
                    <SelectField {...fieldProps("gender")} label="Gender 👥" optional autoComplete="sex">
                      <option value="">Select gender</option>
                      {GENDER_OPTIONS.map((option) => (
                        <option key={option} value={option}>
                          {option}
                        </option>
                      ))}
                    </SelectField>
                  </fieldset>

                  {submitErrors.form && (
                    <p role="alert" className="text-xs text-status-error font-semibold">
                      {submitErrors.form}
                    </p>
                  )}

                  <div className="flex flex-wrap gap-3 pt-4 border-t border-paper-line">
                    <button type="submit" className="btn-primary rounded-xl px-6 py-3 text-xs font-bold">
                      💾 Save changes
                    </button>
                    <button type="button" onClick={cancelEditing} className="btn-outline rounded-xl px-6 py-3 text-xs font-bold">
                      Cancel ✕
                    </button>
                  </div>
                </form>
              ) : (
                <div className="pt-6">
                  <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {details.map(([label, value]) => (
                      <div key={label} className="p-4 rounded-2xl bg-paper/50 border border-paper-line flex flex-col gap-1">
                        <dt className={labelClass}>{label}</dt>
                        <dd className="font-semibold text-sm text-ink">{value}</dd>
                      </div>
                    ))}
                  </dl>

                  <div className="mt-8 pt-6 border-t border-paper-line flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-2 text-xs text-ink-400">
                      <span>Ready to travel?</span>
                      <Link to="/search" className="font-bold text-signal hover:underline">
                        Book a new bus ticket →
                      </Link>
                    </div>
                    <Link to="/profile/bookings" className="btn-outline rounded-xl px-5 py-2.5 text-xs font-bold">
                      🎟️ View booking history
                    </Link>
                  </div>
                </div>
              )}
            </div>

            {/* Travel Policies & Preferences Card */}
            <div className="card p-6 sm:p-8 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h3 className="text-base font-bold text-ink mb-1">Traveler Preferences & Security 🛡️</h3>
              <p className="text-xs text-ink-400 mb-4">Default options applied to your online booking requests.</p>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                <div className="p-3.5 rounded-xl border border-paper-line bg-paper/30">
                  <span className="font-bold text-ink block">SMS & WhatsApp Alerts</span>
                  <span className="text-emerald-600 font-semibold mt-0.5 block">Enabled</span>
                </div>
                <div className="p-3.5 rounded-xl border border-paper-line bg-paper/30">
                  <span className="font-bold text-ink block">Seat Preference</span>
                  <span className="text-ink-600 mt-0.5 block">Window preferred</span>
                </div>
                <div className="p-3.5 rounded-xl border border-paper-line bg-paper/30">
                  <span className="font-bold text-ink block">Ticket Format</span>
                  <span className="text-ink-600 mt-0.5 block">Mobile QR Code</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
