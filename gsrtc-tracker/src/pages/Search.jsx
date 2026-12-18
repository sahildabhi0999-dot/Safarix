import { useEffect, useMemo, useState } from "react";
import { useSearchParams, useNavigate } from "react-router-dom";
import SearchForm from "../components/SearchForm.jsx";
import SearchFilters from "../components/SearchFilters.jsx";
import SearchResultsList from "../components/SearchResultsList.jsx";
import BookingProgress from "../components/BookingProgress.jsx";
import { applyFilters, sortBuses } from "../utils/searchUtils.js";
import { Sliders, Arrow } from "../components/icons.jsx";
import apiClient from "../utils/apiClient.js";

const DEFAULT_FILTERS = {
  busTypes: [],
  departureBuckets: [],
  priceBuckets: [],
  availableOnly: false,
  sortId: "recommended",
};

const todayISO = () => {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
};

function formatJourneyDate(date) {
  if (!date || date === todayISO()) return "Today";
  try {
    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  } catch {
    return date;
  }
}

export default function Search() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [query, setQuery] = useState(() => {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const date = searchParams.get("date");
    const passengers = searchParams.get("passengers");
    return from || to
      ? { from: from || "", to: to || "", date: date || todayISO(), passengers: Number(passengers) || 1 }
      : null;
  });
  const [status, setStatus] = useState("idle"); // idle | loading | results | empty
  const [rawResults, setRawResults] = useState([]);
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [searchError, setSearchError] = useState("");

  const handleSearch = async (values) => {
    setQuery(values);
    setStatus("loading");
    setSearchError("");
    setRawResults([]);
    setFilters(DEFAULT_FILTERS);

    try {
      const params = new URLSearchParams({
        from: values.from || "",
        to: values.to || "",
        date: values.date || "",
        passengers: values.passengers || 1,
      }).toString();

      const res = await apiClient.get(`/search/buses?${params}`);
      const matches = Array.isArray(res?.results) ? res.results : Array.isArray(res?.data) ? res.data : null;
      if (!matches) throw new Error("The bus search service returned an unexpected response.");
      setRawResults(matches);
      setStatus(matches.length ? "results" : "empty");
    } catch (err) {
      setSearchError(err.message || "Unable to search buses. Please try again.");
      setStatus("error");
    }
  };

  // Run search automatically if query params exist on mount
  useEffect(() => {
    const from = searchParams.get("from");
    const to = searchParams.get("to");
    const date = searchParams.get("date");
    const passengers = searchParams.get("passengers");
    if (from || to) {
      handleSearch({
        from: from || "",
        to: to || "",
        date: date || todayISO(),
        passengers: Number(passengers) || 1,
      });
    }
  }, [searchParams]);

  const busTypeOptions = useMemo(
    () => [...new Set(rawResults.map((bus) => bus.busType))].sort(),
    [rawResults]
  );

  const visibleResults = useMemo(() => {
    if (status !== "results") return [];
    const filtered = applyFilters(rawResults, filters);
    return sortBuses(filtered, filters.sortId);
  }, [rawResults, filters, status]);

  const hasSearched = status !== "idle";

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        <BookingProgress currentStep={1} />
        {/* Top Reference Blue Header Banner matching Screenshot 2026-10-14 182243.png & 182428.png */}
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-navy-light text-white p-6 sm:p-8 shadow-md mb-8">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigate(-1)}
                aria-label="Go back"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20 hover:bg-white/25 transition-all"
              >
                <Arrow className="h-4 w-4 rotate-180" />
              </button>
              <div>
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white flex items-center gap-2">
                  <span>Select bus 🚌</span>
                </h1>
                {query?.from && query?.to ? (
                  <p className="text-xs sm:text-sm font-semibold text-blue-100 mt-0.5">
                    {query.from} → {query.to} · {formatJourneyDate(query.date)}
                  </p>
                ) : (
                  <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                    Search schedules across Gujarat
                  </p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur text-xs font-semibold text-white border border-white/20">
                🚌 {visibleResults.length} {visibleResults.length === 1 ? "bus" : "buses"} available
              </div>
            </div>
          </div>
        </div>

        {/* Search Input Form */}
        <div className="mb-8">
          <SearchForm onSearch={handleSearch} initialValues={query} />
        </div>

        {/* Results Area */}
        {hasSearched && (
          <div className="space-y-6">
            {/* Horizontal Sort By Quick Pills matching Screenshot 2026-10-14 182428.png */}
            <div className="flex items-center justify-between gap-4 flex-wrap pb-2 border-b border-paper-line">
              <div className="flex items-center gap-2 overflow-x-auto pb-1 max-w-full">
                <span className="text-xs font-bold uppercase tracking-wider text-ink-400 mr-1 shrink-0">
                  Sort by:
                </span>
                {[
                  { id: "recommended", label: "🌟 All" },
                  { id: "price", label: "🏷️ Cheapest" },
                  { id: "departure", label: "🕒 Earliest" },
                  { id: "duration", label: "⚡ Fastest" },
                ].map((opt) => {
                  const isActive = filters.sortId === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilters({ ...filters, sortId: opt.id })}
                      className={`px-4 py-2 rounded-full text-xs font-bold transition-all shrink-0 ${
                        isActive
                          ? "bg-signal text-white shadow-sm"
                          : "bg-white border border-paper-line text-ink-600 hover:border-signal/40"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <div className="hidden sm:flex items-center gap-2 text-xs text-ink-400">
                <Sliders className="h-4 w-4 text-signal" />
                <span className="font-semibold text-ink">{visibleResults.length} options</span>
              </div>
            </div>

            {/* Layout: Filters Sidebar + Bus Cards */}
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-[300px_1fr]">
              <SearchFilters
                filters={filters}
                onChange={setFilters}
                onReset={() => setFilters(DEFAULT_FILTERS)}
                busTypeOptions={busTypeOptions}
                resultCount={visibleResults.length}
              />

              <div className="min-w-0">
                <SearchResultsList
                  status={status}
                  errorMessage={searchError}
                  buses={visibleResults}
                  from={query?.from}
                  to={query?.to}
                  passengers={Number(query?.passengers) || 1}
                />
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
