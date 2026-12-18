import { useEffect, useState } from "react";
import { Link, Navigate, useParams } from "react-router-dom";
import PageHero from "../components/PageHero.jsx";
import { FactGrid, Fact } from "../components/FactGrid.jsx";
import PassengerSummaryCard from "../components/PassengerSummaryCard.jsx";
import apiClient from "../utils/apiClient.js";
import CancelBookingButton from "../components/CancelBookingButton.jsx";
import SosButton from "../components/SosButton.jsx";
import { hasDeparted } from "../utils/cancellationUtils.js";
import { getCurrentUser } from "../utils/authUtils.js";

const departedAlready = (b) => hasDeparted(b, new Date(), 12);

export default function BookingDetails() {
  const { id } = useParams();
  const [booking, setBooking] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    apiClient.get(`/bookings/${id}`).then((response) => { if (active) setBooking(response?.data || null); })
      .catch((err) => { if (active) setError(err.message || "Unable to load booking details."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  if (!getCurrentUser()) return <Navigate to="/login" replace />;
  if (loading) return <section className="container-page pt-20 pb-16 text-center" aria-busy="true"><p className="text-sm font-semibold text-ink-400 animate-pulse">Loading booking details…</p></section>;
  if (error || !booking) return <section className="container-page pt-20 pb-16"><p role="alert" className="text-sm text-status-error">{error || "Booking not found."}</p><Link to="/profile/bookings" className="btn-outline mt-4">My bookings 🎟️</Link></section>;
  const bySeat = Object.fromEntries((booking.passengers || []).map((row) => [row.seatNumber, row]));
  const expired = booking.holdExpiresAt && new Date(booking.holdExpiresAt) <= new Date();
  return (
    <>
      <PageHero
        compact
        eyebrow="Booking details 🎫"
        title={`PNR: ${booking.pnr}`}
        description={`Status: ${booking.status} · Payment: ${booking.paymentStatus || "UNPAID"} · Travel Date: ${booking.journeyDate}`}
      />
      <section className="container-page pb-10 sm:pb-12">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 items-start">
          <div className="min-w-0 space-y-6">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Bus Service 🚌</span>
                <span className="text-sm font-bold text-ink mt-1 block">{booking.busName || "Bus service"}</span>
                <span className="text-xs text-ink-400">{booking.busNumber}</span>
              </div>
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Route 🗺️</span>
                <span className="text-sm font-bold text-ink mt-1 block truncate">{booking.from} → {booking.to}</span>
              </div>
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Departure 🕒</span>
                <span className="text-sm font-bold text-ink mt-1 block">{booking.departureTime}</span>
                <span className="text-xs text-ink-400">{booking.journeyDate}</span>
              </div>
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">Seats 💺</span>
                <span className="font-mono text-sm font-bold text-signal mt-1 block">{(booking.seats || []).join(", ")}</span>
                <span className="text-xs text-emerald-600 font-semibold">{booking.status}</span>
              </div>
            </div>

            {booking.status === "CONFIRMED" && booking.ticketReference && (
              <div className="card p-6 rounded-3xl bg-emerald-50/60 border border-emerald-200 shadow-xs flex flex-wrap items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-emerald-800">Ticket reference 🎟️</p>
                  <p className="mt-1 font-mono text-xl font-extrabold text-emerald-950 tnum">{booking.ticketReference}</p>
                </div>
                <span className="px-3.5 py-1.5 rounded-full bg-emerald-600 text-white font-bold text-xs shadow-xs">
                  Confirmed
                </span>
              </div>
            )}

            {booking.status === "CONFIRMED" && !departedAlready(booking) && <SosButton booking={booking} />}
            {["CONFIRMED", "PENDING"].includes(booking.status) && (
              <CancelBookingButton
                booking={booking}
                onCancelled={(update) => setBooking((current) => ({ ...current, status: "CANCELLED", cancelledAt: update?.cancelledAt, refund: update?.refund || null }))}
              />
            )}
            {booking.status === "CANCELLED" && (
              <div className="card p-5 rounded-2xl bg-white border border-status-error/30 text-xs text-ink-400">
                <p className="font-bold text-status-error">Cancelled{booking.cancelledAt ? ` on ${new Date(booking.cancelledAt).toLocaleString("en-IN")}` : ""}</p>
                {booking.refund && booking.refund.amount > 0 && <p className="mt-1">Refund ₹{booking.refund.amount} · {String(booking.refund.status).toLowerCase()}</p>}
              </div>
            )}

            <div className="card p-6 sm:p-8 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h2 className="text-base font-bold text-ink mb-1">Passenger Manifest 👥</h2>
              <p className="text-xs text-ink-400 mb-6">Registered passengers on this booking reference.</p>
              <div className="space-y-3">
                {(booking.seats || []).map((seat) => (
                  <PassengerSummaryCard key={seat} seatLabel={seat} passenger={bySeat[seat] || {}} />
                ))}
              </div>
            </div>

            {booking.status === "PENDING" && (
              <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium">
                No payment was processed yet. This pending reservation is held temporarily and will expire unless completed.
              </div>
            )}
          </div>

          {/* Right Sidebar: Summary & Actions */}
          <div className="space-y-5">
            <div className="card p-6 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h3 className="text-base font-bold text-ink mb-1">Booking Overview 📋</h3>
              <p className="text-xs text-ink-400 mb-5">Financial & reservation record</p>

              <div className="space-y-3 pb-5 border-b border-paper-line text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Total Paid 💰:</span>
                  <span className="font-mono text-base font-bold text-ink">₹{booking.totalAmount}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Payment Status 💳:</span>
                  <span className="font-bold text-ink">{booking.paymentStatus || "UNPAID"}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-ink-400">Hold Status ⏳:</span>
                  <span className="font-semibold text-ink">{expired ? "Expired" : booking.status === "PENDING" ? "Active Hold" : "Confirmed"}</span>
                </div>
              </div>

              <div className="pt-5 space-y-3">
                <Link to="/profile/bookings" className="btn-primary w-full rounded-2xl py-3 text-xs font-bold text-center">
                  Back to my bookings 🎟️
                </Link>
                <Link to="/search" className="btn-outline w-full rounded-2xl py-3 text-xs font-bold text-center">
                  Book another bus 🚌
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
