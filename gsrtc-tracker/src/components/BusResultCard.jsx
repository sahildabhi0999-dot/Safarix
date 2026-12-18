import { STATUS_LABEL, STATUS_CLASS } from "../utils/statusUtils.js";
import { Clock } from "./icons.jsx";

export default function BusResultCard({ bus, passengers = 1, onViewDetails, onBookNow }) {
  const insufficientSeats = bus.status !== "sold-out" && bus.availableSeats < passengers;

  const bookNowDisabledReason = !onBookNow
    ? "Available in a future phase"
    : bus.status === "sold-out"
      ? "This bus is sold out"
      : insufficientSeats
        ? `Only ${bus.availableSeats} seat${bus.availableSeats === 1 ? "" : "s"} available`
        : undefined;

  const rating = bus.rating;
  const isOnTime = bus.status === "on-time" || bus.status === "scheduled" || bus.status === "enroute";

  return (
    <li
      onClick={onViewDetails}
      className={`card rounded-3xl border border-paper-line bg-white p-6 sm:p-7 shadow-card transition-all duration-200 hover:shadow-lg hover:border-signal/50 ${
        onViewDetails ? "cursor-pointer" : ""
      }`}
    >
      {/* Top Row: Service, available rating when supplied, and fare */}
      <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-paper-line">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h3 className="text-lg font-extrabold text-ink">{bus.busName}</h3>
            <span className="font-mono text-xs font-bold text-signal bg-signal-dim px-2.5 py-0.5 rounded-lg border border-signal/15 tnum">
              {bus.busNumber}
            </span>
            {rating != null && <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-xs font-bold text-amber-800">★ {rating}</span>}
          </div>
          <p className="text-xs text-ink-400 mt-1 font-semibold flex items-center gap-2">
            <span className="text-ink font-bold">{bus.busType}</span>
            <span>•</span>
            <span>{bus.amenities?.length ? bus.amenities.join(" • ") : "Amenities not listed"}</span>
          </p>
        </div>

        <div className="text-right">
          <p className="font-mono text-3xl font-extrabold text-navy tnum">
            ₹{bus.fare}
          </p>
          <p className="text-[11px] font-semibold text-ink-400">Fare shown for this listing</p>
        </div>
      </div>

      {/* Middle Row: Departure, Timeline with Duration Pill, and Arrival */}
      <div className="py-6 grid grid-cols-1 sm:grid-cols-[1.2fr_auto_1.2fr] items-center gap-4 sm:gap-8 bg-paper/30 rounded-2xl p-4 my-4 border border-paper-line/60">
        {/* Departure */}
        <div>
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-ink tnum">
              {bus.departureTime}
            </span>
            <span className="text-xs font-bold uppercase text-ink-400">🕒 Departure</span>
          </div>
          <span className="text-sm font-bold text-ink block mt-0.5 truncate">
            {bus.from || "Origin Depot"}
          </span>
        </div>

        {/* Timeline connector matching reference */}
        <div className="flex flex-col items-center px-2">
          <div className="flex items-center gap-2 w-32 sm:w-44">
            <div className="h-2.5 w-2.5 rounded-full bg-signal ring-4 ring-signal-dim shrink-0" />
            <div className="h-[2px] flex-1 border-t-2 border-dashed border-signal/40" />
            <div className="px-3 py-1 rounded-full bg-signal-dim border border-signal/20 text-[11px] font-extrabold text-signal whitespace-nowrap shadow-xs">
              {bus.duration || "Direct"}
            </div>
            <div className="h-[2px] flex-1 border-t-2 border-dashed border-signal/40" />
            <div className="h-2.5 w-2.5 rounded-full bg-signal ring-4 ring-signal-dim shrink-0" />
          </div>
          <span className="text-[10px] font-bold text-ink-400 uppercase tracking-wider mt-1.5 flex items-center gap-1">
            <Clock className="h-3 w-3" /> Scheduled trip
          </span>
        </div>

        {/* Arrival */}
        <div className="sm:text-right">
          <div className="flex items-baseline gap-2 sm:justify-end">
            <span className="text-xs font-bold uppercase text-ink-400">🏁 Arrival</span>
            <span className="font-mono text-2xl sm:text-3xl font-extrabold text-ink tnum">
              {bus.arrivalTime}
            </span>
          </div>
          <span className="text-sm font-bold text-ink block mt-0.5 truncate">
            {bus.to || "Destination Stand"}
          </span>
        </div>
      </div>

      {/* Bottom Row: Seat count progress, Amenities, Status, and Action Buttons */}
      <div className="pt-4 border-t border-paper-line flex flex-wrap items-center justify-between gap-4">
        {/* Left Badges */}
        <div className="flex flex-wrap items-center gap-4">
          {/* Seats left progress */}
          <div className="flex items-center gap-2.5">
            <div className="flex flex-col">
              <span className="text-xs font-bold text-ink">
                {bus.availableSeats == null ? "Seat availability not listed" : `💺 ${bus.availableSeats}${bus.totalSeats ? ` of ${bus.totalSeats}` : ""} seats listed`}
              </span>
              {bus.availableSeats != null && bus.totalSeats > 0 && <div className="w-28 h-1.5 rounded-full bg-paper-line overflow-hidden mt-1">
                <div
                  className="h-full bg-signal rounded-full transition-all"
                  style={{
                    width: `${Math.min(100, Math.max(0, ((bus.totalSeats - bus.availableSeats) / bus.totalSeats) * 100))}%`,
                  }}
                />
              </div>}
            </div>
          </div>

          {bus.amenities?.length > 0 && <span className="text-xs font-medium text-ink-600">✨ {bus.amenities.join(" · ")}</span>}

          {/* Status badge */}
          {isOnTime ? (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 text-emerald-800 text-xs font-bold border border-emerald-200">
              <span className="h-2 w-2 rounded-full bg-blue-500" />
              Schedule listed
            </span>
          ) : (
            <span className={`text-xs font-bold px-3 py-1 rounded-full ${STATUS_CLASS[bus.status]}`}>
              {STATUS_LABEL[bus.status]}
            </span>
          )}

          {insufficientSeats && (
            <span className="text-xs font-bold text-status-error bg-red-50 px-2.5 py-0.5 rounded-full border border-red-200">
              Need {passengers} seats
            </span>
          )}
        </div>

        {/* Right Buttons */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!onViewDetails}
            onClick={(e) => {
              e.stopPropagation();
              onViewDetails?.();
            }}
            className="btn-outline rounded-xl px-5 py-2.5 text-xs font-bold hover:border-signal"
          >
            🗺️ Route info
          </button>
          <button
            type="button"
            disabled={!onBookNow || bus.status === "sold-out" || insufficientSeats}
            onClick={(e) => {
              e.stopPropagation();
              onBookNow?.();
            }}
            title={bookNowDisabledReason}
            className="btn-primary rounded-xl px-7 py-2.5 text-xs font-bold shadow-md hover:shadow-lg disabled:cursor-not-allowed disabled:opacity-40"
          >
            💺 Select seats
          </button>
        </div>
      </div>
    </li>
  );
}
