import { useEffect, useState } from "react";
import { useParams, useLocation, useNavigate, Navigate } from "react-router-dom";
import PassengerSummaryCard from "../components/PassengerSummaryCard.jsx";
import BookingProgress from "../components/BookingProgress.jsx";
import { Arrow, DotsVertical, Check } from "../components/icons.jsx";
import { isPassengerValid } from "../utils/passengerUtils.js";
import apiClient from "../utils/apiClient.js";
import { readServerBookingPrice } from "../utils/fareUtils.js";

export default function BookingSummary() {
  const { id } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const bus = location.state?.bus;
  const selectedSeats = location.state?.selectedSeats ?? [];
  const passengers = location.state?.passengers ?? {};
  const journeyDate = location.state?.journeyDate;
  const scheduleId = location.state?.scheduleId;
  const [priceQuote, setPriceQuote] = useState(null);
  const [priceLoading, setPriceLoading] = useState(true);
  const [priceError, setPriceError] = useState("");

  const hasSeats = selectedSeats.length > 0;
  const hasValidPassengers =
    hasSeats && selectedSeats.every((seat) => passengers[seat] && isPassengerValid(passengers[seat]));

  useEffect(() => {
    let active = true;
    if (!scheduleId || !hasSeats) {
      setPriceQuote(null);
      setPriceError("Server pricing is unavailable for this schedule.");
      setPriceLoading(false);
      return () => {
        active = false;
      };
    }
    setPriceLoading(true);
    setPriceError("");
    apiClient
      .post("/bookings/quote", { scheduleId, seatCount: selectedSeats.length })
      .then((response) => {
        if (!active) return;
        if (readServerBookingPrice(response) === null)
          throw new Error("The server returned invalid fare details. Please refresh and try again.");
        setPriceQuote(response.data);
      })
      .catch((error) => {
        if (!active) return;
        setPriceQuote(null);
        setPriceError(error.message || "Unable to verify the fare with the server.");
      })
      .finally(() => {
        if (active) setPriceLoading(false);
      });
    return () => {
      active = false;
    };
  }, [scheduleId, selectedSeats.length, hasSeats]);

  if (!bus) return <Navigate to="/search" replace />;
  if (!hasSeats) return <Navigate to={`/bus/${id}/book`} replace />;
  if (!hasValidPassengers) return <Navigate to={`/bus/${id}/passengers`} replace />;

  const handleBack = () => navigate(-1);
  const handleProceedToPayment = () => {
    if (!priceQuote || readServerBookingPrice(priceQuote) === null) return;
    navigate(`/bus/${bus.id}/payment`, {
      state: { bus, selectedSeats, passengers, journeyDate, scheduleId, priceQuote },
    });
  };

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        <BookingProgress currentStep={4} />
        {/* Blue Header Banner */}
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
                  Booking summary 📋
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                  {bus.busName} · {bus.busNumber} · {bus.from} → {bus.to}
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
            {/* Travel Info Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">📅 Journey date</span>
                <span className="text-sm font-bold text-ink mt-0.5 block">{journeyDate || "Today"}</span>
              </div>
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🕒 Departure</span>
                <span className="text-sm font-bold text-ink mt-0.5 block">{bus.departureTime}</span>
              </div>
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🏁 Arrival</span>
                <span className="text-sm font-bold text-ink mt-0.5 block">{bus.arrivalTime}</span>
              </div>
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">💺 Seats selected</span>
                <span className="text-sm font-bold text-signal mt-0.5 block font-mono">
                  {[...selectedSeats].sort().join(", ")}
                </span>
              </div>
            </div>

            {/* Passengers list */}
            <div className="card p-6 sm:p-8 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h2 className="text-base font-bold text-ink mb-4">Passenger Details 👥</h2>
              <div className="space-y-3">
                {selectedSeats.map((seat) => (
                  <PassengerSummaryCard key={seat} seatLabel={seat} passenger={passengers[seat]} />
                ))}
              </div>
            </div>

            <div className="card space-y-2 rounded-3xl border border-paper-line bg-white p-5 shadow-sm sm:p-6">
              <h2 className="flex items-center gap-2 text-base font-bold text-ink"><span aria-hidden="true">ℹ️</span> Before you continue</h2>
              <p className="text-sm leading-relaxed text-ink-400">Review the fare and booking details shown for this trip. Any cancellation or refund terms depend on the service terms presented for the booking.</p>
            </div>

            {/* Travel Information Note */}
            <div className="card p-5 rounded-2xl bg-white border border-paper-line text-xs text-ink-600 space-y-1.5">
              <div className="flex items-center gap-2 font-bold text-ink">
                <Check className="h-4 w-4 text-emerald-600" />
                <span>🧳 Before you board</span>
              </div>
              <p>Review the boarding stop and departure time in your booking details, and keep your booking reference accessible.</p>
            </div>
          </div>

          {/* Right Sidebar: Fare Breakdown Card */}
          <div className="hidden lg:block sticky top-24 space-y-5">
            <div className="card p-6 sm:p-7 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h2 className="text-base font-bold text-ink mb-4">Fare Breakdown 🧾</h2>
              <div className="space-y-3.5 text-sm">
                <div className="flex items-center justify-between text-ink-600">
                  <span>Base Fare per Seat</span>
                  <span className="font-mono font-semibold">
                    {priceQuote ? `₹${priceQuote.baseFare}` : priceLoading ? "Loading…" : "—"}
                  </span>
                </div>
                <div className="flex items-center justify-between text-ink-600">
                  <span>Passenger Seats</span>
                  <span className="font-mono font-semibold">{selectedSeats.length}</span>
                </div>
                <div className="pt-4 border-t border-paper-line flex items-center justify-between text-base font-bold text-ink">
                  <span>Total Payable</span>
                  <span className="font-mono text-2xl text-signal">
                    {priceQuote ? `₹${priceQuote.totalAmount}` : priceLoading ? "Calculating…" : "—"}
                  </span>
                </div>
              </div>

              {priceError && (
                <p className="mt-4 text-xs text-status-error font-medium" role="alert">
                  {priceError}
                </p>
              )}

              <div className="mt-6 pt-5 border-t border-paper-line space-y-3">
                <button
                  type="button"
                  disabled={priceLoading || !priceQuote}
                  onClick={handleProceedToPayment}
                  className="btn-primary w-full rounded-2xl py-3.5 text-sm font-bold shadow-md hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Proceed to payment 💳
                </button>
                <button
                  type="button"
                  onClick={handleBack}
                  className="btn-outline w-full rounded-2xl py-3 text-sm font-bold"
                >
                  ⬅️ Back
                </button>
              </div>
            </div>

            <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs text-xs text-ink-600 space-y-2">
              <div className="flex items-center gap-2 font-bold text-ink">
                <Check className="h-4 w-4 text-emerald-600" />
                <span>Fare and trip details</span>
              </div>
              <p className="text-[11px] text-ink-400 leading-relaxed">
                  Review the fare quote and seat details before continuing. Your confirmation will show the details returned for this booking.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Bar */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-paper-line bg-white/95 backdrop-blur shadow-lg py-4 print:hidden">
        <div className="container-page flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-ink-400">Total Fare</p>
            <p className="text-xl sm:text-2xl font-extrabold text-ink font-mono tnum">
              {priceQuote ? `₹${priceQuote.totalAmount}` : priceLoading ? "Loading…" : "Unavailable"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button type="button" onClick={handleBack} className="btn-outline rounded-xl px-5 py-3 text-sm font-bold">
              ⬅️ Back
            </button>
            <button
              type="button"
              disabled={priceLoading || !priceQuote}
              onClick={handleProceedToPayment}
              className="btn-primary rounded-xl px-7 py-3 text-sm font-bold shadow-md hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
            >
              Proceed to payment 💳
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
