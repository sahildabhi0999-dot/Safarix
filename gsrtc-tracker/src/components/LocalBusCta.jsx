import { Link } from "react-router-dom";
import { Arrow, CuteBusLogo } from "./icons.jsx";

export default function LocalBusCta() {
  return (
    <section aria-label="Local bus tracking" className="container-page py-6">
      <div className="card p-6 sm:p-7 rounded-3xl bg-gradient-to-r from-paper-dim/80 via-white to-navy/5 border border-paper-line shadow-sm flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
        <div className="flex items-center gap-4">
          <CuteBusLogo className="h-12 w-12 shrink-0 shadow-sm" />
          <div className="flex flex-col">
            <span className="text-[10px] font-bold uppercase tracking-wider text-signal">
              🚌 Local city routes
            </span>
            <h2 className="text-lg font-bold text-ink">Local bus routes &amp; location reports 📍</h2>
            <p className="text-xs text-ink-400 mt-0.5">
              Browse route and stop details. Bus locations appear only when a conductor device reports GPS data.
            </p>
          </div>
        </div>

        <Link
          to="/local-bus"
          className="btn-primary rounded-xl px-6 py-3 text-xs font-bold shrink-0 self-start sm:self-auto shadow-sm"
        >
          <span>Track local buses 🧭</span>
          <Arrow className="h-4 w-4" />
        </Link>
      </div>
    </section>
  );
}
