import { useState } from "react";
import { reportTripCrowd } from "../utils/conductorApi.js";

const LEVEL_STYLE = { LOW: "text-emerald-700", MEDIUM: "text-amber-600", HIGH: "text-orange-600", FULL: "text-status-error" };

// Lets the conductor report how many passengers are on board; the depot sees the crowd level.
export default function CrowdReportCard({ scheduleId, totalSeats }) {
  const [count, setCount] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [last, setLast] = useState(null);

  const submit = async (event) => {
    event.preventDefault();
    setError("");
    const value = Number(count);
    if (count === "" || !Number.isInteger(value) || value < 0) return setError("Enter the number of passengers on board.");
    setBusy(true);
    try {
      const response = await reportTripCrowd(scheduleId, value);
      setLast(response?.data || null);
      setCount("");
    } catch (err) { setError(err.message || "Unable to submit crowd report."); }
    finally { setBusy(false); }
  };

  return (
    <form onSubmit={submit} className="card flex flex-col gap-3 p-5" aria-label="Report crowd level" noValidate>
      <h2 className="text-xl font-bold tracking-tight text-ink">Crowd Report 👥</h2>
      <p className="text-xs text-ink-400">Passengers on board right now{totalSeats ? ` (capacity ${totalSeats})` : ""}.</p>
      <div className="flex gap-2">
        <input type="number" min="0" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} aria-label="Passengers on board" className="w-28 rounded-xl border border-paper-line px-3 py-2 text-sm focus:border-navy focus:outline-none" />
        <button type="submit" disabled={busy} className="btn-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60">{busy ? "Sending…" : "Submit report"}</button>
      </div>
      {error && <p role="alert" className="text-xs text-status-error">{error}</p>}
      {last && <p role="status" className="text-xs text-ink-400">Reported: <span className={`font-bold ${LEVEL_STYLE[last.crowdLevel] || ""}`}>{last.crowdLevel}</span> ({last.occupancyPercentage}% full)</p>}
    </form>
  );
}
