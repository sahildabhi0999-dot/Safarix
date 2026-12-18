const KIND_LABEL = {
  departure: "🕒 Departure",
  stop: "📍 Stop",
  arrival: "🏁 Arrival",
};

/**
 * Route/stop timeline for the bus details page. Deliberately mirrors
 * JourneyTimeline.jsx's layout (mono time column + rule-separated rows)
 * rather than introducing a new visual pattern for what is, structurally,
 * the same kind of content: an ordered sequence of time-stamped points.
 */
export default function RouteTimeline({ stops, showTimes = true }) {
  return (
    <div className="rule-t">
      {stops.map((stop, index) => (
        <div
          key={`${stop.name}-${index}`}
          className="grid grid-cols-1 gap-1 rule-b py-5 sm:grid-cols-[100px_1fr] sm:gap-6"
        >
          <span className="font-mono text-sm font-medium text-ink-400 tnum">{showTimes ? stop.time : "Stop"}</span>
          <div>
            <h3 className="text-sm font-semibold text-ink">{stop.name}</h3>
            <p className="mt-0.5 text-xs uppercase tracking-wide text-ink-400">
              {KIND_LABEL[stop.kind]}
            </p>
          </div>
        </div>
      ))}
    </div>
  );
}
