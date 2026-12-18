import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ConcentricCircle, Pin, Calendar, People, Swap, Search } from "./icons.jsx";
import MagicShimmerButton from "./MagicShimmerButton.jsx";
import { useSearchMeta } from "../utils/searchMetaApi.js";

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

export default function SearchCard() {
  const { locations } = useSearchMeta();
  const navigate = useNavigate();
  const [tripType, setTripType] = useState("oneway"); // oneway | roundtrip
  const [values, setValues] = useState({
    from: "Ahmedabad",
    to: "Surat",
    date: todayISO(),
    passengers: 1,
  });

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleSwap = () => {
    setValues((prev) => ({ ...prev, from: prev.to, to: prev.from }));
  };

  const handleQuickLocation = (loc) => {
    if (!values.from) {
      setValues((prev) => ({ ...prev, from: loc }));
    } else {
      setValues((prev) => ({ ...prev, to: loc }));
    }
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const params = new URLSearchParams({
      from: values.from.trim(),
      to: values.to.trim(),
      date: values.date,
      passengers: values.passengers,
    });
    navigate(`/search?${params.toString()}`);
  };

  return (
    <div className="card p-6 sm:p-8 shadow-card border border-paper-line bg-white rounded-3xl">
      {/* Trip Type Toggle & Quick tags */}
      <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-paper-line">
        <div className="flex items-center gap-2 bg-paper-dim/80 p-1 rounded-full">
          <button
            type="button"
            onClick={() => setTripType("oneway")}
            className={`px-4 py-2 text-xs font-bold rounded-full transition-all duration-200 ${
              tripType === "oneway"
                ? "bg-signal text-white shadow-sm"
                : "text-ink-600 hover:text-ink"
            }`}
          >
            → One way 🚌
          </button>
          <button
            type="button"
            onClick={() => setTripType("roundtrip")}
            className={`px-4 py-2 text-xs font-bold rounded-full transition-all duration-200 ${
              tripType === "roundtrip"
                ? "bg-signal text-white shadow-sm"
                : "text-ink-600 hover:text-ink"
            }`}
          >
            ⇄ Round trip 🔄
          </button>
        </div>

        {/* Quick popular routes */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-ink-400 font-medium mr-1 hidden sm:inline">🔥 Popular:</span>
          {["Ahmedabad", "Surat", "Vadodara", "Rajkot"].map((city) => (
            <button
              key={city}
              type="button"
              onClick={() => handleQuickLocation(city)}
              className="px-3 py-1 rounded-full bg-paper-dim text-ink-600 hover:bg-signal-dim hover:text-signal transition-colors font-medium"
            >
              {city}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={handleSubmit} className="mt-6">
        <div className="grid grid-cols-1 lg:grid-cols-[1fr_auto_1fr_1.2fr_auto] items-center gap-3">
          {/* From input */}
          <div className="flex items-center gap-3 rounded-2xl border border-paper-line bg-paper/50 px-4 py-3.5 focus-within:border-signal focus-within:bg-white transition-all">
            <ConcentricCircle className="h-5 w-5 shrink-0 text-signal" />
            <div className="flex flex-1 flex-col">
              <label htmlFor="home-from" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                📍 From (Boarding Stop)
              </label>
              <input
                id="home-from"
                name="from"
                list="home-locations"
                required
                value={values.from}
                onChange={handleChange}
                placeholder="Boarding City / Stop"
                className="w-full bg-transparent text-sm font-semibold text-ink placeholder:text-ink-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Swap button */}
          <div className="flex items-center justify-center -my-2 lg:my-0">
            <button
              type="button"
              onClick={handleSwap}
              aria-label="Swap origin and destination"
              className="flex h-10 w-10 items-center justify-center rounded-full bg-signal text-white shadow-md transition-transform duration-200 hover:scale-110 active:scale-95"
            >
              <Swap className="h-4 w-4" />
            </button>
          </div>

          {/* To input */}
          <div className="flex items-center gap-3 rounded-2xl border border-paper-line bg-paper/50 px-4 py-3.5 focus-within:border-signal focus-within:bg-white transition-all">
            <Pin className="h-5 w-5 shrink-0 text-signal" />
            <div className="flex flex-1 flex-col">
              <label htmlFor="home-to" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                🏁 To (Dropping Point)
              </label>
              <input
                id="home-to"
                name="to"
                list="home-locations"
                required
                value={values.to}
                onChange={handleChange}
                placeholder="Dropping City / Stop"
                className="w-full bg-transparent text-sm font-semibold text-ink placeholder:text-ink-400 focus:outline-none"
              />
            </div>
          </div>

          {/* Date & Passenger group */}
          <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto] gap-3">
            {/* Travel Date */}
            <div className="flex items-center gap-3 rounded-2xl border border-paper-line bg-paper/50 px-4 py-3.5 focus-within:border-signal focus-within:bg-white transition-all">
              <Calendar className="h-5 w-5 shrink-0 text-signal" />
              <div className="flex flex-1 flex-col">
                <label htmlFor="home-date" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                  📅 Select date
                </label>
                <input
                  id="home-date"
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
                <label htmlFor="home-passengers" className="text-[10px] font-bold uppercase tracking-wider text-ink-400">
                  💺 Seats
                </label>
                <select
                  id="home-passengers"
                  name="passengers"
                  value={values.passengers}
                  onChange={handleChange}
                  className="bg-transparent text-sm font-semibold text-ink focus:outline-none cursor-pointer"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n} {n === 1 ? "seat" : "seats"}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>

          {/* Submit Search button */}
          <MagicShimmerButton
            type="submit"
            className="btn-primary rounded-2xl px-8 py-4 h-full min-h-[52px] shadow-md hover:shadow-lg transition-all text-base font-bold flex items-center justify-center gap-2 w-full lg:w-auto"
          >
            <Search className="h-5 w-5" />
            <span>Search bus ✨</span>
          </MagicShimmerButton>
        </div>

        <datalist id="home-locations">
          {locations.map((city) => (
            <option key={city} value={city} />
          ))}
        </datalist>
      </form>
    </div>
  );
}
