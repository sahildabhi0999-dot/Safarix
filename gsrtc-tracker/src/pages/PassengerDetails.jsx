import { useState } from "react";
import { useParams, useLocation, useNavigate, Navigate, Link } from "react-router-dom";
import PassengerFormCard from "../components/PassengerFormCard.jsx";
import BookingProgress from "../components/BookingProgress.jsx";
import { Arrow, DotsVertical, Mail, Phone } from "../components/icons.jsx";
import { validatePassenger, isPassengerValid, MOBILE_PATTERN, EMAIL_PATTERN } from "../utils/passengerUtils.js";

const EMPTY_PASSENGER = { fullName: "", age: "", gender: "", mobile: "", email: "" };

export default function PassengerDetails() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const bus = location.state?.bus;
  const selectedSeats = location.state?.selectedSeats ?? [];
  const totalFare = location.state?.totalFare ?? 0;
  const journeyDate = location.state?.journeyDate;

  // Contact details at order level (auto-synced to each passenger record)
  const [contact, setContact] = useState({
    email: "",
    mobile: "",
  });
  const [contactTouched, setContactTouched] = useState({});

  const [passengers, setPassengers] = useState(() =>
    Object.fromEntries(selectedSeats.map((seat) => [seat, { ...EMPTY_PASSENGER }]))
  );
  const [touched, setTouched] = useState({});

  if (!bus || selectedSeats.length === 0) {
    return <Navigate to={bus ? `/bus/${id}/book` : "/search"} replace />;
  }

  const handleContactChange = (field, val) => {
    setContact((prev) => ({ ...prev, [field]: val }));
    // Synchronize to all passengers
    setPassengers((prev) => {
      const next = { ...prev };
      for (const seat of selectedSeats) {
        next[seat] = { ...next[seat], [field]: val };
      }
      return next;
    });
  };

  const handleChange = (seat, field, value) => {
    setPassengers((prev) => ({
      ...prev,
      [seat]: { ...prev[seat], [field]: value },
    }));
  };

  const handleBlur = (seat, field) => {
    setTouched((prev) => ({ ...prev, [`${seat}.${field}`]: true }));
  };

  const errorsBySeat = Object.fromEntries(
    selectedSeats.map((seat) => [seat, validatePassenger(passengers[seat])])
  );

  const visibleErrorsBySeat = Object.fromEntries(
    selectedSeats.map((seat) => [
      seat,
      Object.fromEntries(
        Object.entries(errorsBySeat[seat]).filter(([field]) => touched[`${seat}.${field}`] || (contactTouched[field] && (field === "email" || field === "mobile")))
      ),
    ])
  );

  const contactEmailError = contactTouched.email && (!contact.email ? "Email is required." : !EMAIL_PATTERN.test(contact.email.trim()) ? "Enter a valid email address." : "");
  const contactMobileError = contactTouched.mobile && (!contact.mobile ? "Mobile number is required." : !MOBILE_PATTERN.test(contact.mobile.trim()) ? "Enter a valid 10-digit mobile number." : "");

  const allValid =
    Boolean(contact.email && EMAIL_PATTERN.test(contact.email.trim())) &&
    Boolean(contact.mobile && MOBILE_PATTERN.test(contact.mobile.trim())) &&
    selectedSeats.every((seat) => isPassengerValid(passengers[seat]));

  const handleBack = () => navigate(-1);

  const handleContinue = () => {
    // Touch all to show errors if invalid
    setContactTouched({ email: true, mobile: true });
    const allTouched = {};
    for (const seat of selectedSeats) {
      allTouched[`${seat}.fullName`] = true;
      allTouched[`${seat}.age`] = true;
      allTouched[`${seat}.gender`] = true;
      allTouched[`${seat}.email`] = true;
      allTouched[`${seat}.mobile`] = true;
    }
    setTouched(allTouched);

    if (!allValid) return;
    navigate(`/bus/${bus.id}/booking-summary`, {
      state: {
        bus,
        selectedSeats,
        totalFare,
        journeyDate,
        scheduleId: location.state?.scheduleId,
        passengers,
      },
    });
  };

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        <BookingProgress currentStep={3} />
        {/* Header Banner matching Screenshot 2026-10-14 182447.png */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handleBack}
                aria-label="Go back"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20 hover:bg-white/25 transition-all"
              >
                <Arrow className="h-4 w-4 rotate-180" />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  Passenger details 👤
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                  {bus.from} → {bus.to}
                </p>
              </div>
            </div>

            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20">
              <DotsVertical className="h-4 w-4" />
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 items-start">
          <div className="min-w-0 space-y-6">

        {/* Contact Details Card matching Screenshot 2026-10-14 182447.png */}
        <div className="card p-6 rounded-3xl border border-paper-line bg-white shadow-sm mb-8">
          <h2 className="text-base font-bold text-ink mb-1">Contact Details 📱</h2>
          <p className="text-xs text-ink-400 mb-5">Your e-ticket and trip alerts will be sent here.</p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {/* Email ID */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="contact-email" className="text-xs font-bold uppercase tracking-wider text-ink-600">
                Email ID * 📧
              </label>
              <div
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 bg-paper/30 transition-all ${
                  contactEmailError ? "border-status-error bg-red-50/20" : "border-paper-line focus-within:border-signal focus-within:bg-white"
                }`}
              >
                <Mail className="h-4 w-4 text-ink-400" />
                <input
                  id="contact-email"
                  type="email"
                  value={contact.email}
                  onChange={(e) => handleContactChange("email", e.target.value)}
                  onBlur={() => setContactTouched((p) => ({ ...p, email: true }))}
                  placeholder="Enter your email"
                  className="w-full bg-transparent text-sm font-semibold text-ink placeholder:text-ink-400 focus:outline-none"
                />
              </div>
              {contactEmailError && <p className="text-xs text-status-error font-medium">{contactEmailError}</p>}
            </div>

            {/* Mobile number */}
            <div className="flex flex-col gap-1.5">
              <label htmlFor="contact-mobile" className="text-xs font-bold uppercase tracking-wider text-ink-600">
                Mobile number * 📞
              </label>
              <div
                className={`flex items-center gap-3 rounded-xl border px-4 py-3 bg-paper/30 transition-all ${
                  contactMobileError ? "border-status-error bg-red-50/20" : "border-paper-line focus-within:border-signal focus-within:bg-white"
                }`}
              >
                <Phone className="h-4 w-4 text-ink-400" />
                <input
                  id="contact-mobile"
                  type="tel"
                  maxLength={10}
                  value={contact.mobile}
                  onChange={(e) => handleContactChange("mobile", e.target.value)}
                  onBlur={() => setContactTouched((p) => ({ ...p, mobile: true }))}
                  placeholder="Enter your mobile number"
                  className="w-full bg-transparent text-sm font-semibold text-ink placeholder:text-ink-400 focus:outline-none"
                />
              </div>
              {contactMobileError && <p className="text-xs text-status-error font-medium">{contactMobileError}</p>}
            </div>
          </div>
        </div>

        {/* Passenger Forms per Seat */}
        <div className="space-y-6">
          {selectedSeats.map((seat) => (
            <PassengerFormCard
              key={seat}
              seatLabel={seat}
              passenger={passengers[seat]}
              errors={visibleErrorsBySeat[seat]}
              onChange={(field, value) => handleChange(seat, field, value)}
              onBlur={(field) => handleBlur(seat, field)}
            />
          ))}
        </div>

        {/* Traveler Guidelines & Identity Proof Policy */}
        <div className="card p-6 rounded-3xl border border-paper-line bg-white shadow-sm space-y-3">
          <h2 className="text-sm font-bold text-ink flex items-center gap-2">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-signal-dim text-signal font-bold text-xs">ℹ</span>
            Traveler Guidelines & ID Verification 🛡️
          </h2>
          <ul className="space-y-2 text-xs text-ink-600">
            <li className="flex items-start gap-2">
              <span className="text-emerald-600 font-bold mt-0.5">•</span>
              <span>All passengers must carry a valid Government-issued photo ID (Aadhaar, Voter ID, Driving License, or Passport) during travel.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-600 font-bold mt-0.5">•</span>
              <span>Ensure the passenger names entered above match the names on the identity documents to prevent boarding disputes with the conductor.</span>
            </li>
            <li className="flex items-start gap-2">
              <span className="text-emerald-600 font-bold mt-0.5">•</span>
              <span>Children above 5 years of age require full ticket reservation with allocated seats.</span>
            </li>
          </ul>
        </div>
      </div>

      {/* Desktop Right Sidebar Card */}
      <div className="hidden lg:block sticky top-24">
            <div className="card p-6 sm:p-7 rounded-3xl border border-paper-line bg-white shadow-sm">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-4 border-b border-paper-line">
                <div>
                  <h2 className="text-base font-bold text-ink">{bus.busName}</h2>
                  <p className="text-xs text-ink-400 font-medium">
                    {bus.busNumber} · {bus.busType}
                  </p>
                </div>
                <div className="text-xs font-bold text-signal bg-signal-dim px-3 py-1 rounded-full">
                  {journeyDate || "Today"}
                </div>
              </div>

              <div className="py-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2">
                <div>
                  <p className="font-mono text-lg font-bold text-ink">{bus.departureTime}</p>
                  <p className="text-xs text-ink-400 truncate">{bus.from}</p>
                </div>
                <div className="flex flex-col items-center">
                  <div className="flex items-center gap-1 w-20">
                    <div className="h-1.5 w-1.5 rounded-full bg-signal" />
                    <div className="h-[1px] flex-1 border-t border-dashed border-signal/40" />
                    <div className="h-1.5 w-1.5 rounded-full bg-signal" />
                  </div>
                  <span className="text-[10px] font-bold text-signal-ink mt-1">
                    {bus.duration || "Direct"}
                  </span>
                </div>
                <div className="text-right">
                  <p className="font-mono text-lg font-bold text-ink">{bus.arrivalTime}</p>
                  <p className="text-xs text-ink-400 truncate">{bus.to}</p>
                </div>
              </div>

              <div className="py-3 border-t border-paper-line space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Seats:</span>
                  <span className="font-mono font-bold text-signal">{[...selectedSeats].sort().join(", ")}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Total base fare:</span>
                  <span className="font-mono font-bold text-ink">₹{totalFare}</span>
                </div>
              </div>

              <div className="pt-4 border-t border-paper-line">
                <button
                  type="button"
                  onClick={handleContinue}
                  className="btn-primary w-full rounded-2xl py-3.5 text-sm font-bold shadow-md hover:shadow-lg transition-all"
                >
                  Continue to Summary 📋
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Summary Bar matching Screenshot 2026-10-14 182447.png */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-paper-line bg-white/95 backdrop-blur shadow-lg py-4 print:hidden">
        <div className="container-page flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-ink-400">
              {selectedSeats.length} {selectedSeats.length === 1 ? "Seat" : "Seats"} |{" "}
              <span className="text-signal font-bold">{[...selectedSeats].sort().join(", ")}</span>
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-ink font-mono tnum">
              ₹{totalFare}
            </p>
          </div>

          <button
            type="button"
            onClick={handleContinue}
            className="btn-primary rounded-xl px-8 py-3.5 text-sm font-bold shadow-md hover:shadow-lg transition-all"
          >
            Continue ➡️
          </button>
        </div>
      </div>
    </div>
  );
}
