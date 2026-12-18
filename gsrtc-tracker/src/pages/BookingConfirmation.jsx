import { useEffect, useState } from "react";
import { useLocation, useParams, Link, Navigate } from "react-router-dom";
import { QrCode, Luggage, Arrow, Check, CuteBusLogo } from "../components/icons.jsx";
import PassengerSummaryCard from "../components/PassengerSummaryCard.jsx";
import apiClient from "../utils/apiClient.js";

export default function BookingConfirmation() {
  const { id } = useParams();
  const location = useLocation();
  const [booking, setBooking] = useState(location.state?.booking || null);
  const [loading, setLoading] = useState(!booking);
  const [error, setError] = useState("");
  const bookingId = location.state?.booking?.id;
  const paymentError = location.state?.paymentError || "";

  useEffect(() => {
    if (booking || !bookingId) {
      setLoading(false);
      return undefined;
    }
    let active = true;
    apiClient
      .get(`/bookings/${bookingId}`)
      .then((response) => {
        if (active) setBooking(response?.data || null);
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load booking details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [booking, bookingId]);

  if (!booking && !loading && !error) return <Navigate to="/search" replace />;
  if (loading)
    return (
      <section className="container-page pt-20 pb-10 text-center sm:pt-24 sm:pb-12" aria-busy="true">
        <CuteBusLogo className="h-12 w-12 animate-pulse mx-auto mb-3" />
        <p className="text-sm font-semibold text-ink-400">Loading booking details…</p>
      </section>
    );
  if (error)
    return (
      <section className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12">
        <div className="card p-8 rounded-3xl bg-white border border-paper-line text-center max-w-lg mx-auto">
          <p role="alert" className="text-sm font-bold text-status-error">
            {error}
          </p>
          <Link to="/profile/bookings" className="btn-primary mt-4 inline-flex rounded-xl">
            My bookings
          </Link>
        </div>
      </section>
    );

  if (!booking || !["PENDING", "EXPIRED", "CONFIRMED"].includes(booking.status))
    return <Navigate to="/profile/bookings" replace />;

  const passengerBySeat = Object.fromEntries(
    (booking.passengers || []).map((passenger) => [passenger.seatNumber, passenger])
  );
  const primaryPassenger = booking.passengers?.[0]?.fullName || "Traveler";
  const expiresAt = booking.holdExpiresAt ? new Date(booking.holdExpiresAt) : null;
  const bookingConfirmed = booking.status === "CONFIRMED";
  const localDemo = booking.bookingMode === "LOCAL_DEMO";
  const demoPayment = booking.paymentStatus === "DEMO" || booking.paymentMethod === "DEMO_PAYMENT";
  const expired =
    booking.status === "EXPIRED" ||
    (booking.status === "PENDING" && expiresAt && expiresAt <= new Date());
  const confirmed = bookingConfirmed && Boolean(booking.ticketReference);

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page max-w-5xl">
        {/* Status message */}
        <div className="text-center mb-8">
          <div className="inline-flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 mb-3 shadow-sm">
            <Check className="h-8 w-8 stroke-[3]" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-ink">
            {confirmed
              ? <>Booking Confirmed! <span aria-hidden="true">🎉</span></>
              : localDemo
                ? "Demo Booking Saved"
                : expired
                  ? "Hold Expired"
                  : "Seat Hold Placed"}
          </h1>
          <p className="text-xs sm:text-sm text-ink-400 mt-1">
            {confirmed
              ? "Your digital ticket is ready. Show this QR code when boarding."
              : localDemo
                ? "Unpaid local demo reservation saved for 15 minutes."
                : "Payment is pending for this journey."}
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1.15fr_380px] gap-8 items-start">
          <div className="min-w-0">
            {/* E-Ticket Card matching Screenshot 2026-10-14 181145.png */}
            <div className="relative rounded-3xl bg-white border border-paper-line shadow-xl overflow-hidden mb-6">
              {/* Top Blue Ticket Header */}
              <div className="bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-7">
                <div className="flex items-center justify-between pb-4 border-b border-white/20">
                  <div className="flex items-center gap-3">
                    <CuteBusLogo className="h-8 w-8" />
                    <span className="font-extrabold tracking-wider text-base uppercase">🎫 Safarix Pass</span>
                  </div>
                  <span className="text-xs font-mono font-bold bg-white/20 px-3 py-1 rounded-full">
                    {confirmed ? "CONFIRMED" : "HOLD"}
                  </span>
                </div>

                {/* Route & Date */}
                <div className="mt-4 flex items-center justify-between">
                  <div>
                    <span className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      {booking.from?.slice(0, 3).toUpperCase() || "AHM"}
                    </span>
                    <p className="text-xs text-blue-100">{booking.from}</p>
                  </div>

                  <div className="flex flex-col items-center px-4">
                    <Arrow className="h-5 w-5 text-white" />
                    <span className="text-[10px] text-blue-200 mt-0.5">{booking.journeyDate}</span>
                  </div>

                  <div className="text-right">
                    <span className="text-2xl sm:text-3xl font-extrabold tracking-tight">
                      {booking.to?.slice(0, 3).toUpperCase() || "SUR"}
                    </span>
                    <p className="text-xs text-blue-100">{booking.to}</p>
                  </div>
                </div>
              </div>

              {/* Ticket Body */}
              <div className="p-6 sm:p-7">
                {/* Passenger & Ticket Number */}
                <div className="flex items-center justify-between pb-4 border-b border-paper-line">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Passenger 👤</span>
                    <span className="text-sm font-bold text-ink">{primaryPassenger}</span>
                  </div>
                  <div className="text-right">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Ticket No / PNR 🎟️</span>
                    <span className="font-mono text-xs font-bold text-signal">{booking.ticketReference || booking.pnr}</span>
                  </div>
                </div>

                {/* Timings */}
                <div className="py-4 flex items-center justify-between text-xs">
                  <div>
                    <span className="font-mono text-base font-bold text-ink block">{booking.departureTime}</span>
                    <span className="text-ink-400">Boarding 🕒</span>
                  </div>
                  <div className="px-3 py-1 rounded-full bg-signal-dim text-signal font-bold text-[10px]">
                    Direct Service
                  </div>
                  <div className="text-right">
                    <span className="font-mono text-base font-bold text-ink block">{booking.arrivalTime || "Arrival"}</span>
                    <span className="text-ink-400">Drop-off 🏁</span>
                  </div>
                </div>

                {/* Details Grid: Seat, Baggage, Coach */}
                <div className="grid grid-cols-3 gap-3 py-4 border-y border-paper-line text-center">
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Seat 💺</span>
                    <span className="font-mono text-base font-bold text-ink">
                      {(booking.seats || []).join(", ") || "—"}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Baggage 🧳</span>
                    <span className="text-xs font-bold text-ink">Up to 15 kg</span>
                  </div>
                  <div>
                    <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Amount 🏷️</span>
                    <span className="font-mono text-base font-bold text-signal">₹{booking.totalAmount}</span>
                  </div>
                </div>
              </div>

              {/* Ticket Cutout Notches on Left and Right */}
              <div className="relative flex items-center justify-center my-1">
                <div className="absolute -left-4 h-8 w-8 rounded-full bg-paper border-r border-paper-line" />
                <div className="w-full border-t-2 border-dashed border-paper-line mx-4" />
                <div className="absolute -right-4 h-8 w-8 rounded-full bg-paper border-l border-paper-line" />
              </div>

              {/* Bottom QR Code Section matching Screenshot 2026-10-14 181145.png */}
              <div className="p-6 sm:p-7 flex flex-col items-center justify-center bg-paper/20">
                <div className="p-3 rounded-2xl bg-white border border-paper-line shadow-xs">
                  <QrCode className="h-32 w-32 text-ink" />
                </div>
                <span className="text-xs font-bold uppercase tracking-wider text-ink-400 mt-3">
                  Scan ticket at boarding 📱
                </span>
              </div>
            </div>
          </div>

          {/* Right Sidebar: Post-Booking Actions & Commuter Support */}
          <div className="space-y-5 sticky top-24">
            <div className="card p-6 sm:p-7 rounded-3xl bg-white border border-paper-line shadow-sm space-y-4">
              <h3 className="text-base font-bold text-ink">Trip Actions ⚡</h3>
              <p className="text-xs text-ink-400">Review the booking details and check tracking availability for this trip.</p>

              <div className="space-y-3 pt-1">
                <Link
                  to={`/bus/${id}/track`}
                  className="btn-primary w-full rounded-2xl py-3.5 text-sm font-bold shadow-md hover:shadow-lg flex items-center justify-center gap-2"
                >
                  <span className="h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                  <span>Check trip tracking 📡</span>
                </Link>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="btn-outline w-full rounded-2xl py-3 text-sm font-bold flex items-center justify-center gap-2"
                >
                  <span>🖨️ Print / Save Ticket PDF</span>
                </button>

                <Link
                  to="/profile/bookings"
                  className="btn-outline w-full rounded-2xl py-3 text-sm font-bold flex items-center justify-center"
                >
                  View My Bookings 🎟️
                </Link>

                <Link
                  to="/search"
                  className="w-full rounded-2xl py-2.5 text-xs font-bold text-ink-600 hover:text-ink text-center block"
                >
                  ← Book Another Journey 🚌
                </Link>
              </div>
            </div>

            <div className="card rounded-2xl border border-paper-line bg-white p-5 shadow-xs">
              <p className="text-sm font-bold text-ink">💬 Need help with this trip?</p>
              <p className="mt-1 text-xs leading-relaxed text-ink-400">Use the Safarix contact form and include your booking reference so you can describe the issue clearly.</p>
              <Link to="/contact#contact-form" className="mt-3 inline-flex min-h-9 items-center text-xs font-bold text-signal hover:underline">Contact Safarix <Arrow className="ml-1 h-3.5 w-3.5" /></Link>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
