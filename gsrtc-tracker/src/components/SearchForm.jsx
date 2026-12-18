import { useState } from "react";
import { ConcentricCircle, Pin, Calendar, People, Swap, Search, Arrow } from "./icons.jsx";
import MagicShimmerButton from "./MagicShimmerButton.jsx";
import { useSearchMeta } from "../utils/searchMetaApi.js";
import { validateSearch } from "../utils/searchUtils.js";

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

const RECENT_SEARCHES = [
  { from: "Ahmedabad", to: "Surat" },
  { from: "Vadodara", to: "Rajkot" },
  { from: "Ahmedabad", to: "Gandhinagar" },
];

export default function SearchForm({ onSearch, initialValues }) {
  const { locations } = useSearchMeta();
  const [tripType, setTripType] = useState("oneway");
  const [activeTab, setActiveTab] = useState("recent"); // recent | saved
  const [values, setValues] = useState({
    from: initialValues?.from || "",
    to: initialValues?.to || "",
    date: initialValues?.date || todayISO(),
    passengers: initialValues?.passengers || 1,
  });
  const [errors, setErrors] = useState({});

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleSwap = () => {
    setValues((prev) => ({ ...prev, from: prev.to, to: prev.from }));
  };

  const handleQuickRecent = (item) => {
    const next = { ...values, from: item.from, to: item.to };
    setValues(next);
    onSearch(next);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const validationErrors = validateSearch(values);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length === 0) {
      onSearch(values);
    }
  };

  return (
    <div className="card p-6 sm:p-8 shadow-card border border-paper-line bg-white rounded-3xl">
      {/* Trip Mode Switcher matching Screenshot 2026-10-14 182411.png */}
      <div className="flex items-center gap-2 mb-6">
        <button
          type="button"
          onClick={() => setTripType("oneway")}
          className={`px-5 py-2 text-xs font-bold rounded-full transition-all duration-200 ${
            tripType === "oneway"
              ? "bg-signal text-white shadow-sm"
              : "bg-paper-dim text-ink-600 hover:text-ink"
          }`}
        >
          → One way 🚌
        </button>
        <button
          type="button"
          onClick={() => setTripType("roundtrip")}
          className={`px-5 py-2 text-xs font-bold rounded-full transition-all duration-200 ${
            tripType === "roundtrip"
              ? "bg-signal text-white shadow-sm"
              : "bg-paper-dim text-ink-600 hover:text-ink"
          }`}
        >
          ⇄ Round trip 🔄
        </button>
      </div>

      <form onSubmit={handleSubmit} noValidate>
        <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_auto_1.1fr_1.3fr_auto] items-center gap-3">
          {/* From input */}
          <div className="flex flex-col">
            <div
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 bg-paper/50 transition-all ${
                errors.from ? "border-status-error bg-red-50/20" : "border-paper-line focus-within:border-signal focus-within:bg-white"
              }`}
            >
              <ConcentricCircle className="h-5 w-5 shrink-0 text-signal" />
              <div className="flex flex-1 flex-col">
                <label htmlFor="search-from" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                  📍 From (Boarding Stop)
                </label>
                <input
                  id="search-from"
                  name="from"
                  list="search-locations"
                  value={values.from}
                  onChange={handleChange}
                  placeholder="Boarding Stop"
                  className="w-full bg-transparent text-sm font-semibold text-ink placeholder:text-ink-400 focus:outline-none"
                />
              </div>
            </div>
            {errors.from && <span className="text-xs text-status-error mt-1 pl-2">{errors.from}</span>}
          </div>

          {/* Swap button */}
          <div className="flex items-center justify-center -my-2 lg:my-0">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap source and destination"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-signal text-white shadow-md transition-transform duration-200 hover:scale-110 active:scale-95"
            >
              <Swap className="h-4 w-4" />
            </button>
          </div>

          {/* To input */}
          <div className="flex flex-col">
            <div
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 bg-paper/50 transition-all ${
                errors.to ? "border-status-error bg-red-50/20" : "border-paper-line focus-within:border-signal focus-within:bg-white"
              }`}
            >
              <Pin className="h-5 w-5 shrink-0 text-signal" />
              <div className="flex flex-1 flex-col">
                <label htmlFor="search-to" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                  🏁 To (Dropping Point)
                </label>
                <input
                  id="search-to"
                  name="to"
                  list="search-locations"
                  value={values.to}
                  onChange={handleChange}
                  placeholder="Dropping Point"
                  className="w-full bg-transparent text-sm font-semibold text-ink placeholder:text-ink-400 focus:outline-none"
                />
              </div>
            </div>
            {errors.to && <span className="text-xs text-status-error mt-1 pl-2">{errors.to}</span>}
          </div>

          {/* Date & Passengers */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-2">
            <div
              className={`flex items-center gap-3 rounded-2xl border px-4 py-3.5 bg-paper/50 transition-all ${
                errors.date ? "border-status-error bg-red-50/20" : "border-paper-line focus-within:border-signal focus-within:bg-white"
              }`}
            >
              <Calendar className="h-5 w-5 shrink-0 text-signal" />
              <div className="flex flex-1 flex-col">
                <label htmlFor="search-date" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                  📅 Select date
                </label>
                <input
                  id="search-date"
                  name="date"
                  type="date"
                  min={todayISO()}
                  value={values.date}
                  onChange={handleChange}
                  className="w-full bg-transparent text-sm font-semibold text-ink focus:outline-none"
                />
              </div>
            </div>

            {/* Passengers */}
            <div className="flex items-center gap-2 rounded-2xl border border-paper-line bg-paper/50 px-3 py-3.5 focus-within:border-signal focus-within:bg-white transition-all">
              <People className="h-4 w-4 shrink-0 text-signal" />
              <div className="flex flex-col">
                <label htmlFor="search-passengers" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                  💺 Seats
                </label>
                <select
                  id="search-passengers"
                  name="passengers"
                  value={values.passengers}
                  onChange={handleChange}
                  className="bg-transparent text-sm font-semibold text-ink focus:outline-none cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Search Button */}
          <MagicShimmerButton
            type="submit"
            className="btn-primary rounded-2xl px-8 py-4 h-full min-h-[52px] shadow-md hover:shadow-lg transition-all text-base font-bold flex items-center justify-center gap-2 w-full lg:w-auto"
          >
            <Search className="h-5 w-5" />
            <span>Search bus ✨</span>
          </MagicShimmerButton>
        </div>

        <datalist id="search-locations">
          {locations.map((city) => (
            <option key={city} value={city} />
          ))}
        </datalist>
      </form>

      {/* Tabs below search matching Screenshot 2026-10-14 182230.png & 182411.png */}
      <div className="mt-8 pt-6 border-t border-paper-line">
        <div className="flex items-center gap-6 border-b border-paper-line mb-4">
          <button
            type="button"
            onClick={() => setActiveTab("recent")}
            className={`pb-2.5 text-xs font-bold transition-all relative ${
              activeTab === "recent"
                ? "text-signal border-b-2 border-signal"
                : "text-ink-400 hover:text-ink"
            }`}
          >
            🕒 Recent Search
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("saved")}
            className={`pb-2.5 text-xs font-bold transition-all relative ${
              activeTab === "saved"
                ? "text-signal border-b-2 border-signal"
                : "text-ink-400 hover:text-ink"
            }`}
          >
            ⭐ Saved bus Route
          </button>
        </div>

        {activeTab === "recent" ? (
          <div className="flex flex-wrap items-center gap-3">
            {RECENT_SEARCHES.map((item, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => handleQuickRecent(item)}
                className="flex items-center gap-2 rounded-xl border border-paper-line bg-paper/40 px-3.5 py-2 text-xs font-semibold text-ink transition-colors hover:border-signal hover:bg-white group"
              >
                <Pin className="h-3.5 w-3.5 text-signal" />
                <span>
                  {item.from} → {item.to}
                </span>
                <Arrow className="h-3 w-3 text-ink-400 group-hover:text-signal group-hover:translate-x-0.5 transition-all" />
              </button>
            ))}
          </div>
        ) : (
          <div className="text-xs text-ink-400">
            No saved routes yet. Star routes during search to bookmark them here.
          </div>
        )}
      </div>
    </div>
  );
}
