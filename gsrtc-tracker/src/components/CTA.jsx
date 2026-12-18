import { BusMark, Arrow } from "./icons.jsx";
import { Link } from "react-router-dom";

export default function CTA({
  title = "Track your journey today 🚌",
  description = "Search a route, review the trip details and check tracking when location data is available.",
  primaryLabel = "Track bus 🧭",
  primaryTo = "/",
  secondaryLabel = "Explore routes 🗺️",
  secondaryTo = "/about",
}) {
  return (
    <section className="container-page">
      <div className="flex flex-col gap-8 rounded-3xl border border-white/10 bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white px-6 py-10 shadow-lift sm:flex-row sm:items-center sm:justify-between sm:px-12 sm:py-12">
        <div className="flex items-start gap-5 max-w-lg">
          <BusMark className="mt-1.5 h-7 w-7 shrink-0 text-accent" />
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold leading-tight text-white">{title}</h2>
            <p className="mt-3 text-sm sm:text-base text-slate-200">{description}</p>
          </div>
        </div>
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
          <Link to={primaryTo} className="btn-accent">
            {primaryLabel}
            <Arrow className="h-4 w-4" />
          </Link>
          <Link
            to={secondaryTo}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-xl border border-paper/25 px-6 py-3.5 text-sm font-semibold text-paper transition-colors duration-200 hover:border-paper hover:bg-white/10"
          >
            {secondaryLabel}
          </Link>
        </div>
      </div>
    </section>
  );
}
