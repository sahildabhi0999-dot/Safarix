import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate, useLocation, Navigate } from "react-router-dom";
import SeatMap from "../components/SeatMap.jsx";
import BookingProgress from "../components/BookingProgress.jsx";
import { Arrow, DotsVertical } from "../components/icons.jsx";
import { getCurrentUser } from "../utils/authUtils.js";
import apiClient from "../utils/apiClient.js";

const formatDate = (value) =>
  value
    ? new Date(`${value}T00:00:00`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

export default function SeatSelection() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const bus = location.state?.bus;
  const [availability, setAvailability] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selectedSeats, setSelectedSeats] = useState([]);

  useEffect(() => {
    if (!bus?.scheduleId) {
      setLoading(false);
      setError("Search for a route and travel date before selecting seats.");
      return undefined;
    }
    let active = true;
    setLoading(true);
    setError("");
    apiClient
      .get(`/bookings/schedules/${bus.scheduleId}/availability`)
      .then((response) => {
        if (!response?.data?.configured)
          throw new Error("Seat layout is not configured for this bus yet.");
        if (active) setAvailability(response.data);
      })
      .catch((err) => {
        if (active) setError(err.message || "Unable to load seat availability.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [bus?.scheduleId]);

  const seatMap = useMemo(() => {
    if (!availability) return null;
    const grouped = new Map();
    availability.seats.forEach((seat) => {
      const rowNumber =
        Number(seat.rowIndex) +
        (availability.seats.some((item) => Number(item.rowIndex) === 0) ? 1 : 0);
      const row = grouped.get(rowNumber) || [];
      const split = (bus?.busType || "").toLowerCase().includes("sleeper") ? 1 : 2;
      row.push({
        label: seat.seatNumber,
        side: Number(seat.columnIndex) < split ? "left" : "right",
        columnIndex: Number(seat.columnIndex),
        available: seat.available,
      });
      grouped.set(rowNumber, row);
    });
    const rows = [...grouped.entries()]
      .sort((a, b) => a[0] - b[0])
      .map(([number, seats]) => ({
        number,
        seats: seats.sort((a, b) => a.columnIndex - b.columnIndex),
      }));
    return {
      rows,
      bookedSeats: new Set(
        availability.seats.filter((seat) => !seat.available).map((seat) => seat.seatNumber)
      ),
      isSleeper: (bus?.busType || "").toLowerCase().includes("sleeper"),
    };
  }, [availability, bus?.busType]);

  if (!bus) return <Navigate to="/search" replace />;

  const toggleSeat = (label) =>
    setSelectedSeats((prev) =>
      prev.includes(label) ? prev.filter((seat) => seat !== label) : [...prev, label]
    );

  const handleContinue = () => {
    if (!selectedSeats.length) return;
    const nextState = {
      bus,
      selectedSeats,
      totalFare: selectedSeats.length * (availability?.fare || bus.fare),
      journeyDate: availability?.travelDate || bus.travelDate,
      scheduleId: availability?.scheduleId || bus.scheduleId,
    };
    const passengersPath = `/bus/${id}/passengers`;
    if (!getCurrentUser()) {
      navigate("/login", { state: { redirectTo: { pathname: passengersPath, state: nextState } } });
      return;
    }
    navigate(passengersPath, { state: nextState });
  };

  const farePerSeat = availability?.fare ?? bus.fare;
  const totalAmount = selectedSeats.length * (farePerSeat || 0);

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        <BookingProgress currentStep={2} />
        {/* Header Banner matching Screenshot 2026-10-14 182428.png */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20 hover:bg-white/25 transition-all"
              >
                <Arrow className="h-4 w-4 rotate-180" />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  Select Seat 💺
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                  {bus.busName} · {bus.busNumber} · {bus.from} → {bus.to}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20">
                <DotsVertical className="h-4 w-4" />
              </div>
            </div>
          </div>

          {/* Price Filter Pills matching Screenshot 2026-10-14 182428.png */}
          <div className="mt-6 pt-4 border-t border-white/20 flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-blue-100 mr-2">Filter by price:</span>
            <span className="px-4 py-1.5 rounded-full bg-white text-signal font-bold text-xs shadow-sm">
              All Prices
            </span>
            <span className="px-4 py-1.5 rounded-full bg-white/15 text-white font-semibold text-xs border border-white/20">
              ₹{farePerSeat} Standard
            </span>
            {availability && (
              <span className="px-4 py-1.5 rounded-full bg-white/15 text-white font-semibold text-xs border border-white/20 ml-auto">
                {availability.availableSeats} of {availability.totalSeats} seats remaining
              </span>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_400px] gap-8 items-start">
          <div className="min-w-0 space-y-6">
            {/* Travel Information Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">📅 Journey date</span>
                <span className="text-sm font-bold text-ink mt-0.5 block">{formatDate(availability?.travelDate || bus.travelDate)}</span>
              </div>
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🕒 Departure</span>
                <span className="text-sm font-bold text-ink mt-0.5 block">{availability?.departureTime || bus.departureTime}</span>
              </div>
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🏷️ Fare per seat</span>
                <span className="text-sm font-bold text-signal mt-0.5 block">₹{farePerSeat}</span>
              </div>
              <div className="card p-4 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">✨ Status</span>
                <span className="text-sm font-bold text-emerald-600 mt-0.5 block">Available</span>
              </div>
            </div>

            {/* Seat Layout View */}
            <div>
              {loading && (
                <div className="text-center py-10 card p-8 rounded-3xl bg-white border border-paper-line">
                  <p className="text-sm font-semibold text-ink-400 animate-pulse">Loading bus seat map…</p>
                </div>
              )}
              {error && (
                <div role="alert" className="p-6 rounded-2xl bg-red-50 border border-red-200 text-status-error text-sm text-center">
                  {error}
                </div>
              )}
              {seatMap && (
                <SeatMap
                  rows={seatMap.rows}
                  isSleeper={seatMap.isSleeper}
                  bookedSeats={seatMap.bookedSeats}
                  selectedSeats={selectedSeats}
                  fare={farePerSeat}
                  onToggleSeat={toggleSeat}
                />
              )}
            </div>
          </div>

          {/* Desktop Right Sidebar: Trip & Live Selection Summary */}
          <div className="hidden lg:block sticky top-24 space-y-5">
            <div className="card p-6 sm:p-7 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h3 className="text-base font-bold text-ink mb-1">Selection Summary 📋</h3>
              <p className="text-xs text-ink-400 mb-5">{bus.busName} ({bus.busNumber})</p>

              <div className="space-y-4 pb-5 border-b border-paper-line">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink-400 font-medium">Selected Seats:</span>
                  {selectedSeats.length > 0 ? (
                    <span className="font-mono font-bold text-signal bg-signal-dim px-3 py-1 rounded-full">
                      {[...selectedSeats].sort().join(", ")}
                    </span>
                  ) : (
                    <span className="text-ink-400 italic">None selected yet</span>
                  )}
                </div>

                <div className="rounded-2xl bg-paper/60 p-3.5 border border-paper-line space-y-2 text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-ink-400">Route:</span>
                    <span className="font-bold text-ink">{bus.from} → {bus.to}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-400">Travel Date:</span>
                    <span className="font-bold text-ink">{formatDate(availability?.travelDate || bus.travelDate)}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-ink-400">Departure:</span>
                    <span className="font-mono font-bold text-ink">{availability?.departureTime || bus.departureTime}</span>
                  </div>
                </div>

                <div className="space-y-2 pt-2 text-xs text-ink-600">
                  <div className="flex items-center justify-between">
                    <span>Fare per seat:</span>
                    <span className="font-mono font-bold text-ink">₹{farePerSeat}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Seat count:</span>
                    <span className="font-mono font-bold text-ink">{selectedSeats.length}</span>
                  </div>
                  <div className="pt-2 border-t border-paper-line flex items-baseline justify-between text-base font-bold text-ink">
                    <span>Estimated total:</span>
                    <span className="font-mono text-2xl font-extrabold text-signal">₹{totalAmount}</span>
                  </div>
                  <p className="pt-1 text-[11px] text-ink-400">The final fare is shown in the next booking step.</p>
                </div>
              </div>

              <div className="pt-5 space-y-3">
                <button
                  type="button"
                  disabled={!selectedSeats.length || loading || Boolean(error)}
                  onClick={handleContinue}
                  className="btn-primary w-full rounded-2xl py-3.5 text-sm font-bold shadow-md hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {selectedSeats.length === 0 ? "Select a seat to continue" : `Continue with ${selectedSeats.length} seat${selectedSeats.length > 1 ? "s" : ""} ✨`}
                </button>
              </div>
            </div>

            <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs text-xs text-ink-600 space-y-2">
              <div className="flex items-center gap-2 font-bold text-ink">
                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                <span>💺 Review seat availability</span>
              </div>
              <p className="text-[11px] text-ink-400 leading-relaxed">
                Continue to review passenger and fare details before completing your booking.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Summary Bar matching Screenshot 2026-10-14 182439.png */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-paper-line bg-white/95 backdrop-blur shadow-lg py-4 print:hidden">
        <div className="container-page flex items-center justify-between gap-4">
          <div>
            {selectedSeats.length === 0 ? (
              <div>
                <p className="text-xs font-semibold text-ink-400">Select seats to continue</p>
                <p className="text-sm font-bold text-ink">0 Seats selected</p>
              </div>
            ) : (
              <div>
                <p className="text-xs font-semibold text-ink-400">
                  {selectedSeats.length} {selectedSeats.length === 1 ? "Seat" : "Seats"} |{" "}
                  <span className="text-signal font-bold">{[...selectedSeats].sort().join(", ")}</span>
                </p>
                <p className="text-xl sm:text-2xl font-extrabold text-ink font-mono tnum">
                  ₹{totalAmount}
                </p>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={!selectedSeats.length || loading || Boolean(error)}
            onClick={handleContinue}
            className="btn-primary rounded-xl px-8 py-3.5 text-sm font-bold shadow-md hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
          >
            Continue ➡️
          </button>
        </div>
      </div>
    </div>
  );
}
