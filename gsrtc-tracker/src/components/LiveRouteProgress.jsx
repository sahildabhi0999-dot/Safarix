import { BusMark } from "./icons.jsx";

/**
 * `stops` come from getBusStops (each has a `fraction` 0-1 along the
 * route). `progress` (0-1) positions the bus marker. Purely presentational.
 */
export default function LiveRouteProgress({ stops, progress }) {
  return (
    <div className="card my-6 p-5 sm:p-6">
      <div className="relative h-1.5 w-full rounded-full bg-paper-line">
        <div
          className="absolute inset-y-0 left-0 bg-signal"
          style={{ width: `${Math.min(progress, 1) * 100}%` }}
        />
        {stops.map((stop) => (
          <span
            key={stop.name}
            title={`${stop.name} · ${stop.time}`}
            className="absolute top-1/2 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ink-400 bg-paper-card"
            style={{ left: `${stop.fraction * 100}%` }}
          />
        ))}
        <span
          aria-hidden="true"
          className="absolute top-1/2 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-paper-card bg-signal text-white shadow-glow"
          style={{ left: `${Math.min(progress, 1) * 100}%` }}
        >
          <BusMark className="h-3.5 w-3.5" />
        </span>
      </div>

      <div className="mt-4 flex justify-between text-xs text-ink-400">
        <span>{stops[0].name}</span>
        <span>{stops[stops.length - 1].name}</span>
      </div>
    </div>
  );
}
