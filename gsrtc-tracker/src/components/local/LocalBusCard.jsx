import { Link } from "react-router-dom";
import { Arrow, BusMark, Pin } from "../icons.jsx";
import { openStreetMapUrl } from "../LiveLocationMap.jsx";

export default function LocalBusCard({ bus, location, route, from = "", to = "" }) {
  const query = new URLSearchParams();
  if (from) query.set("from", from);
  if (to) query.set("to", to);
  const qs = query.toString() ? `?${query}` : "";
  const coordinates = location?.location;
  const hasCoordinates = coordinates?.latitude != null && coordinates?.longitude != null && Number.isFinite(Number(coordinates.latitude)) && Number.isFinite(Number(coordinates.longitude));
  const reportedAt = coordinates?.timestamp ? new Date(coordinates.timestamp) : null;
  const reportTime = reportedAt && !Number.isNaN(reportedAt.getTime()) ? reportedAt.toLocaleString() : null;

  return (
    <li className="card flex flex-col gap-4 border border-blue-100 bg-white/95 p-5 shadow-card sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-navy to-navy-dark text-white shadow-sm"><BusMark className="h-5 w-5" /></span>
          <div>
            <h3 className="font-display text-base font-bold leading-tight text-ink">{bus.busNumber}</h3>
            <span className="text-xs font-semibold text-signal">Route {route.name}</span>
          </div>
        </div>
        <span className={`rounded-full px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider ${hasCoordinates && location.locationStatus === "CURRENT" ? "bg-emerald-50 text-emerald-700" : "bg-amber-50 text-amber-800"}`}>
          {hasCoordinates ? (location.locationStatus === "CURRENT" ? "Location reported" : "Last report") : "No location report"}
        </span>
      </div>

      <div className="rounded-2xl border border-paper-line bg-paper/60 p-4">
        {hasCoordinates ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="flex items-center gap-2 text-xs font-bold text-ink">
                <Pin className="h-4 w-4 text-signal" />
                {location.locationStatus === "CURRENT" ? "Reported GPS coordinates" : "Last reported GPS coordinates"}
              </p>
              <a
                href={openStreetMapUrl(coordinates.latitude, coordinates.longitude, 15)}
                target="_blank"
                rel="noreferrer"
                className="text-[11px] font-bold text-signal hover:underline"
              >
                Open on map 🗺️
              </a>
            </div>
            <p className="mt-2 font-mono text-sm font-semibold text-ink tnum">
              {Number(coordinates.latitude).toFixed(5)}, {Number(coordinates.longitude).toFixed(5)}
              {coordinates.speedKmh > 0 ? ` · ${Math.round(coordinates.speedKmh)} km/h` : ""}
            </p>
            {reportTime && <p className="mt-1 text-[11px] text-ink-400">Reported {reportTime}</p>}
          </>
        ) : (
          <p className="text-sm leading-relaxed text-ink-400">No live GPS position has been reported for this bus. Stop estimates are not simulated.</p>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-paper-line pt-4">
        <p className="text-xs text-ink-400">🚌 Board directly · ticket issued on the bus.</p>
        <Link to={`/local-bus/${bus.busId}${qs}`} className="btn-primary min-h-10 px-4 py-2 text-xs">
          Route details 🗺️ <Arrow className="h-4 w-4" />
        </Link>
      </div>
    </li>
  );
}
