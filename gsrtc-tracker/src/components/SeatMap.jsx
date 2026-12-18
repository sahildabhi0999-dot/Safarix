import { SteeringWheel, Check } from "./icons.jsx";

function seatClassName(status) {
  const base = "relative flex flex-col items-center justify-center rounded-xl font-mono text-xs font-bold transition-all duration-200 shadow-xs";
  switch (status) {
    case "selected":
      return `${base} border-2 border-signal bg-signal text-white shadow-md scale-105`;
    case "booked":
      return `${base} border border-paper-line bg-slate-200 text-slate-400 cursor-not-allowed select-none opacity-80`;
    default:
      return `${base} border-2 border-paper-line bg-white text-ink hover:border-signal hover:bg-signal-dim/50`;
  }
}

const LEGEND = [
  { status: "default", label: "Available ✨" },
  { status: "booked", label: "Reserved 🔒" },
  { status: "selected", label: "Selected ✅" },
];

export default function SeatMap({ rows, isSleeper, bookedSeats, selectedSeats, onToggleSeat, fare = 0 }) {
  return (
    <div className="seat-map-card card p-6 sm:p-8 rounded-3xl border border-paper-line bg-white shadow-sm w-full">
      {/* Driver Area with Steering Wheel matching Screenshot 2026-10-14 182428.png */}
      <div className="flex items-center justify-between pb-6 mb-6 border-b border-paper-line">
        <div className="flex flex-col">
          <span className="text-xs font-bold uppercase tracking-wider text-ink-400">
            {isSleeper ? "Berth Layout" : "Bus Cabin Layout"}
          </span>
          <span className="text-sm font-bold text-ink">
            {isSleeper ? "Lower / Upper Berth" : "2 + 2 Seater Configuration"}
          </span>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-paper-dim border border-paper-line text-ink-600">
          <span className="text-xs font-bold uppercase tracking-wide">Driver 🛞</span>
          <SteeringWheel className="h-5 w-5 text-ink" />
        </div>
      </div>

      {/* Seat grid */}
      <div
        role="group"
        aria-label={`Seat map, ${isSleeper ? "sleeper" : "seater"} layout`}
        className="flex flex-col gap-3 py-4"
      >
        {rows.map((row) => (
          <div key={row.number} className="flex items-center justify-center gap-3 sm:gap-4">
            {/* Left seats */}
            <div className="flex items-center gap-2">
              {row.seats
                .filter((s) => s.side === "left")
                .map((seat) => (
                  <SeatButton
                    key={seat.label}
                    seat={seat}
                    isSleeper={isSleeper}
                    fare={fare}
                    bookedSeats={bookedSeats}
                    selectedSeats={selectedSeats}
                    onToggleSeat={onToggleSeat}
                  />
                ))}
            </div>

            {/* Aisle */}
            <div className="w-8 sm:w-12 flex items-center justify-center" aria-hidden="true">
              <div className="h-6 w-[2px] bg-paper-line/50 rounded-full" />
            </div>

            {/* Right seats */}
            <div className="flex items-center gap-2">
              {row.seats
                .filter((s) => s.side === "right")
                .map((seat) => (
                  <SeatButton
                    key={seat.label}
                    seat={seat}
                    isSleeper={isSleeper}
                    fare={fare}
                    bookedSeats={bookedSeats}
                    selectedSeats={selectedSeats}
                    onToggleSeat={onToggleSeat}
                  />
                ))}
            </div>
          </div>
        ))}
      </div>

      {/* Legend matching Screenshot 2026-10-14 182428.png "Seats category" */}
      <div className="mt-8 pt-6 border-t border-paper-line">
        <p className="text-xs font-bold uppercase tracking-wider text-ink-400 mb-3 text-center">
          Seats category 💺
        </p>
        <div className="flex flex-wrap items-center justify-center gap-6">
          {LEGEND.map((item) => (
            <div key={item.label} className="flex items-center gap-2.5">
              <span
                className={`h-5 w-5 rounded-md ${
                  item.status === "selected"
                    ? "bg-accent border border-accent"
                    : item.status === "booked"
                      ? "bg-slate-300 border border-slate-300"
                      : "bg-white border-2 border-paper-line"
                }`}
                aria-hidden="true"
              />
              <span className="text-xs font-semibold text-ink-600">{item.label}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

function SeatButton({ seat, isSleeper, fare, bookedSeats, selectedSeats, onToggleSeat }) {
  const isBooked = bookedSeats.has(seat.label);
  const isSelected = selectedSeats.includes(seat.label);
  const status = isBooked ? "booked" : isSelected ? "selected" : "default";

  // Rounded rectangle seat dimensions
  const dims = isSleeper
    ? "h-16 w-12 sm:w-14"
    : "h-12 w-12 sm:h-14 sm:w-14";

  return (
    <button
      type="button"
      disabled={isBooked}
      aria-pressed={isSelected}
      aria-label={`Seat ${seat.label}${isBooked ? ", booked" : isSelected ? ", selected" : ", available"}`}
      onClick={() => onToggleSeat(seat.label)}
      className={`${dims} ${seatClassName(status)}`}
    >
      <span className="text-xs font-bold leading-none">{seat.label}</span>
      {fare > 0 && !isBooked && (
        <span className={`text-[9px] font-semibold mt-1 leading-none ${isSelected ? "text-blue-100" : "text-ink-400"}`}>
          ₹{fare}
        </span>
      )}
      {isSelected && (
        <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-white text-accent shadow-sm">
          <Check className="h-2.5 w-2.5 stroke-[3]" />
        </span>
      )}
    </button>
  );
}
