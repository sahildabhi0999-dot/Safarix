import { Sliders, ChevronDown } from "./icons.jsx";
import { SORT_OPTIONS } from "../utils/searchUtils.js";

const DEPARTURE_BUCKETS = ["Early Morning", "Morning", "Afternoon", "Night"];
const PRICE_BUCKETS = ["Under ₹300", "₹300 – ₹600", "Above ₹600"];

function toggleValue(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export default function SearchFilters({ filters, onChange, onReset, busTypeOptions, resultCount }) {
  const content = (
    <FilterFields filters={filters} onChange={onChange} onReset={onReset} busTypeOptions={busTypeOptions} />
  );

  return (
    <>
      {/* Mobile collapsible filter */}
      <details className="card p-4 rounded-2xl border border-paper-line bg-white shadow-sm lg:hidden mb-4">
        <summary className="flex cursor-pointer list-none items-center justify-between text-sm font-bold text-ink">
          <span className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-signal" />
            <span>⚙️ Filters & Sort</span>
          </span>
          <ChevronDown className="h-4 w-4 text-ink-400" />
        </summary>
        <div className="pt-6 border-t border-paper-line mt-4">{content}</div>
      </details>

      {/* Desktop sidebar card */}
      <div className="hidden lg:block card p-6 rounded-3xl border border-paper-line bg-white shadow-sm sticky top-24">
        <div className="flex items-center justify-between pb-4 border-b border-paper-line mb-6">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-signal" />
            <h2 className="text-sm font-bold text-ink">⚙️ Filters</h2>
          </div>
          <span className="text-xs font-semibold text-ink-400 bg-paper-dim px-2.5 py-0.5 rounded-full">
            {resultCount} found
          </span>
        </div>
        {content}
      </div>
    </>
  );
}

function FilterFields({ filters, onChange, onReset, busTypeOptions }) {
  return (
    <div className="flex flex-col gap-6">
      {/* Bus Service Type Pills */}
      {busTypeOptions.length > 0 && (
        <fieldset className="flex flex-col gap-2.5">
          <legend className="text-xs font-bold uppercase tracking-wider text-ink-400">
            Bus Service type 🚌
          </legend>
          <div className="flex flex-wrap gap-2 mt-1">
            {busTypeOptions.map((type) => {
              const isSelected = filters.busTypes.includes(type);
              return (
                <button
                  key={type}
                  type="button"
                  onClick={() =>
                    onChange({
                      ...filters,
                      busTypes: toggleValue(filters.busTypes, type),
                    })
                  }
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all border ${
                    isSelected
                      ? "bg-signal text-white border-signal shadow-sm"
                      : "bg-paper-dim/70 text-ink-600 border-paper-line hover:border-signal/40"
                  }`}
                >
                  {type}
                </button>
              );
            })}
          </div>
        </fieldset>
      )}

      {/* Departure Time */}
      <fieldset className="flex flex-col gap-2.5">
        <legend className="text-xs font-bold uppercase tracking-wider text-ink-400">
          Departure time 🕒
        </legend>
        <div className="grid grid-cols-2 gap-2 mt-1">
          {DEPARTURE_BUCKETS.map((time) => {
            const isSelected = filters.departureBuckets.includes(time);
            return (
              <button
                key={time}
                type="button"
                onClick={() =>
                  onChange({
                    ...filters,
                    departureBuckets: toggleValue(filters.departureBuckets, time),
                  })
                }
                className={`px-2.5 py-2 rounded-xl text-xs font-semibold transition-all border text-center ${
                  isSelected
                    ? "bg-signal text-white border-signal shadow-sm"
                    : "bg-paper-dim/70 text-ink-600 border-paper-line hover:border-signal/40"
                }`}
              >
                {time}
              </button>
            );
          })}
        </div>
      </fieldset>

      {/* Price Range */}
      <fieldset className="flex flex-col gap-2">
        <legend className="text-xs font-bold uppercase tracking-wider text-ink-400">
          Price range 🏷️
        </legend>
        <div className="flex flex-col gap-1.5 mt-1">
          {PRICE_BUCKETS.map((bucket) => {
            const isSelected = filters.priceBuckets.includes(bucket);
            return (
              <label
                key={bucket}
                className={`flex items-center gap-3 p-2 rounded-xl border text-xs font-semibold cursor-pointer transition-all ${
                  isSelected
                    ? "border-signal bg-signal-dim/50 text-signal-ink"
                    : "border-paper-line bg-white text-ink-600 hover:bg-paper-dim"
                }`}
              >
                <input
                  type="checkbox"
                  checked={isSelected}
                  onChange={() =>
                    onChange({
                      ...filters,
                      priceBuckets: toggleValue(filters.priceBuckets, bucket),
                    })
                  }
                  className="h-4 w-4 rounded border-paper-line text-signal focus:ring-signal"
                />
                <span>{bucket}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {/* Availability toggle */}
      <div className="pt-2 border-t border-paper-line">
        <label className="flex items-center gap-3 text-xs font-bold text-ink cursor-pointer">
          <input
            type="checkbox"
            checked={filters.availableOnly}
            onChange={(e) => onChange({ ...filters, availableOnly: e.target.checked })}
            className="h-4 w-4 rounded border-paper-line text-signal focus:ring-signal"
          />
          <span>🚫 Hide sold-out buses</span>
        </label>
      </div>

      {/* Reset button */}
      <div className="pt-2 border-t border-paper-line flex justify-end">
        <button
          type="button"
          onClick={onReset}
          className="text-xs font-bold text-signal hover:underline"
        >
          🔄 Reset all filters
        </button>
      </div>
    </div>
  );
}
