import { useNavigate } from "react-router-dom";
import { Search, CuteBusLogo } from "./icons.jsx";
import BusResultCard from "./BusResultCard.jsx";

export default function SearchResultsList({ status, buses, from, to, passengers, errorMessage }) {
  const navigate = useNavigate();

  if (status === "loading") return <LoadingState />;
  if (status === "empty") return <EmptyState from={from} to={to} />;
  if (status === "error") return <ErrorState message={errorMessage} />;
  if (status !== "results") return null;

  return (
    <ul className="flex flex-col gap-4">
      {buses.map((bus) => (
        <BusResultCard
          key={bus.scheduleId || bus.id}
          bus={bus}
          passengers={passengers}
          onViewDetails={() => navigate(`/bus/${bus.busId || bus.id}`, { state: { bus } })}
          onBookNow={() => navigate(`/bus/${bus.busId || bus.id}/book`, { state: { bus } })}
        />
      ))}
    </ul>
  );
}

function ErrorState({ message }) {
  return (
    <div role="alert" className="card rounded-2xl border border-red-200 bg-red-50/50 p-6 text-sm text-status-error shadow-sm flex items-start gap-3">
      <svg className="h-5 w-5 shrink-0 text-red-500 mt-0.5" viewBox="0 0 20 20" fill="currentColor">
        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
      </svg>
      <div>
        <p className="font-bold text-red-900">⚠️ Unable to load buses</p>
        <p className="mt-1 text-red-700">{message || "Unable to search buses. Please try again."}</p>
      </div>
    </div>
  );
}

function LoadingState() {
  return (
    <div aria-busy="true" aria-live="polite" className="flex flex-col gap-4">
      <div className="flex items-center gap-3 pb-2">
        <CuteBusLogo className="h-6 w-6 animate-pulse" />
        <span className="text-xs font-bold uppercase tracking-wider text-signal animate-pulse">
          🚌 Searching available buses…
        </span>
      </div>

      {[1, 2, 3].map((i) => (
        <div key={i} className="card rounded-2xl border border-paper-line bg-white p-6 shadow-sm animate-pulse">
          <div className="flex justify-between items-center pb-4 border-b border-paper-line/50">
            <div className="h-5 w-48 bg-paper-dim rounded-md" />
            <div className="h-6 w-20 bg-paper-dim rounded-md" />
          </div>
          <div className="py-6 flex items-center justify-between">
            <div className="h-8 w-24 bg-paper-dim rounded-md" />
            <div className="h-3 w-32 bg-paper-dim rounded-full" />
            <div className="h-8 w-24 bg-paper-dim rounded-md" />
          </div>
          <div className="pt-4 border-t border-paper-line/50 flex justify-between items-center">
            <div className="h-4 w-32 bg-paper-dim rounded-md" />
            <div className="flex gap-2">
              <div className="h-8 w-24 bg-paper-dim rounded-xl" />
              <div className="h-8 w-24 bg-paper-dim rounded-xl" />
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

function EmptyState({ from, to }) {
  return (
    <div aria-live="polite" className="card rounded-3xl border border-paper-line bg-white p-8 sm:p-12 text-center flex flex-col items-center gap-4 shadow-sm">
      <CuteBusLogo className="h-16 w-16 mb-2" />
      <h3 className="text-lg font-bold text-ink">
        🔍 No buses found for this route
      </h3>
      <p className="text-sm text-ink-400 max-w-md">
        We couldn't find scheduled buses between <strong className="text-ink">{from || "origin"}</strong> and <strong className="text-ink">{to || "destination"}</strong> on the selected date.
      </p>
      <div className="flex flex-wrap justify-center gap-2 mt-2">
        <span className="text-xs bg-paper-dim text-ink-600 px-3 py-1 rounded-full">
          💡 Try Ahmedabad → Surat
        </span>
        <span className="text-xs bg-paper-dim text-ink-600 px-3 py-1 rounded-full">
          💡 Try Vadodara → Rajkot
        </span>
      </div>
    </div>
  );
}
