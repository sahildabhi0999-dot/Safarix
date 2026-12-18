export default function LocalStopTimeline({ route, highlight = [] }) {
  return (
    <ol className="flex flex-col">
      {route.stops.map((stop, index) => {
        const isLast = index === route.stops.length - 1;
        const isHighlighted = highlight.includes(stop.name);
        return (
          <li key={stop.stopId} className="relative flex gap-4 pb-5 last:pb-0">
            {!isLast && <span aria-hidden="true" className="absolute left-[11px] top-6 h-[calc(100%-1.25rem)] w-[2px] border-l-2 border-dashed border-blue-200" />}
            <span aria-hidden="true" className="relative z-10 flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 border-blue-200 bg-white text-[11px] font-bold text-blue-800">{index + 1}</span>
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-3 gap-y-1 pt-0.5">
              <span className="text-sm font-medium text-ink">{stop.name}</span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.1em] text-ink-400">
                {isHighlighted ? "📍 Selected stop" : index === 0 ? "🚩 Start" : isLast ? "🏁 Terminus" : "• Stop"}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
