import { useEffect, useState } from "react";
import { useParams, Link, useNavigate, useLocation } from "react-router-dom";
import RouteTimeline from "../components/RouteTimeline.jsx";
import BookingProgress from "../components/BookingProgress.jsx";
import { Track, BusMark, Arrow, DotsVertical, Check } from "../components/icons.jsx";
import { getBusStops } from "../utils/routeUtils.js";
import { STATUS_LABEL, STATUS_CLASS } from "../utils/statusUtils.js";
import apiClient from "../utils/apiClient.js";

export default function BusDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const searchBus = location.state?.bus;
  const [bus, setBus] = useState(() => searchBus || null);
  const [loading, setLoading] = useState(!bus);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState("details"); // live | details | boarding
  const [pointType, setPointType] = useState("boarding"); // boarding | dropping
  const [selectedBoarding, setSelectedBoarding] = useState(0);
  const [selectedDropping, setSelectedDropping] = useState(0);

  useEffect(() => {
    let active = true;
    apiClient
      .get(`/buses/${id}`)
      .then((res) => {
        if (active && res && res.data) {
          const b = res.data;
          setBus((current) => ({
            ...current,
            id: b.id || id,
            busNumber: b.number || b.busNumber || id,
            busName: b.name || b.busName,
            busType: b.type || b.busType,
            amenities: current?.amenities || b.amenities || [],
            from: current?.from,
            to: current?.to,
            departureTime: current?.departureTime,
            arrivalTime: current?.arrivalTime,
            duration: current?.duration,
            fare: current?.fare,
            availableSeats: current?.availableSeats,
            totalSeats: current?.totalSeats || b.seats,
            scheduleId: current?.scheduleId,
            travelDate: current?.travelDate,
            stops: current?.stops,
            status: current?.status || "on-time",
          }));
        }
      })
      .catch((error) => {
        if (active) setLoadError(error.message || "Unable to load bus details.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [id, searchBus]);

  if (!bus && !loading) {
    return (
      <section className="container-page pt-20 pb-10 sm:pt-24 sm:pb-12">
        <div className="card p-8 rounded-3xl bg-white border border-paper-line text-center max-w-lg mx-auto">
          <p role="alert" className="text-sm font-semibold text-status-error">
            {loadError || "Bus details are unavailable. Search again to select a scheduled trip."}
          </p>
          <Link className="btn-primary mt-4 inline-flex rounded-xl" to="/search">
            Back to search
          </Link>
        </div>
      </section>
    );
  }

  if (!bus) return null;

  const stops = bus.stops?.length ? bus.stops : bus.from && bus.to ? getBusStops(bus) : [];
  const isSoldOut = bus.status === "sold-out" || !bus.scheduleId;

  // Boarding & Dropping Points generated from stops
  const boardingPoints = stops.slice(0, Math.max(1, Math.floor(stops.length / 2)));
  const droppingPoints = stops.slice(Math.max(1, Math.floor(stops.length / 2)));

  return (
    <div className="pt-20 pb-10 sm:pt-24 sm:pb-12 min-h-screen">
      <div className="container-page">
        <BookingProgress currentStep={1} />
        {/* Blue Header Banner matching MyBus design */}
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
                <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight text-white">
                  {bus.busName} 🚌
                </h1>
                <p className="text-xs sm:text-sm text-blue-100 mt-0.5">
                  {bus.busNumber} · {bus.busType} · {bus.from} → {bus.to}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white/15 text-white backdrop-blur border border-white/20">
                <DotsVertical className="h-4 w-4" />
              </div>
            </div>
          </div>

          {/* Seat information from the selected service */}
          <div className="mt-6 pt-4 border-t border-white/20 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold text-white">💺 Seats listed:</span>
              <span className="text-xs font-bold text-blue-100">{bus.availableSeats == null ? "Check schedule" : `${bus.availableSeats} available`}</span>
            </div>

            <div className="text-xs font-semibold text-blue-100">
              Trip date: <span className="text-white font-bold">{bus.travelDate || "Choose a date in search"}</span>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-8 items-start">
          <div className="min-w-0">

        {/* Tab Switcher matching Screenshot 2026-10-14 182301.png & 182439.png */}
        <div className="flex items-center gap-2 mb-6 bg-paper-dim/80 p-1.5 rounded-2xl border border-paper-line">
          <button
            type="button"
            onClick={() => setActiveTab("details")}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
              activeTab === "details"
                ? "bg-white text-signal shadow-sm"
                : "text-ink-600 hover:text-ink"
            }`}
          >
            🚌 Bus details
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("live")}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
              activeTab === "live"
                ? "bg-white text-signal shadow-sm"
                : "text-ink-600 hover:text-ink"
            }`}
          >
            🗺️ Route & live status
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("boarding")}
            className={`flex-1 py-2.5 text-xs font-bold rounded-xl transition-all ${
              activeTab === "boarding"
                ? "bg-white text-signal shadow-sm"
                : "text-ink-600 hover:text-ink"
            }`}
          >
            📍 Boarding & dropping
          </button>
        </div>

        {/* TAB 1: BUS DETAILS */}
        {activeTab === "details" && (
          <div className="space-y-6">
            {/* Quick Stats Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🕒 Departure</span>
                <span className="font-mono text-xl font-bold text-ink mt-1 block">{bus.departureTime || "—"}</span>
                <span className="text-xs text-ink-400 truncate block">{bus.from}</span>
              </div>
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🏁 Arrival</span>
                <span className="font-mono text-xl font-bold text-ink mt-1 block">{bus.arrivalTime || "—"}</span>
                <span className="text-xs text-ink-400 truncate block">{bus.to}</span>
              </div>
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">🏷️ Fare</span>
                <span className="font-mono text-xl font-bold text-signal mt-1 block">
                  {bus.fare == null ? "—" : `₹${bus.fare}`}
                </span>
                <span className="text-xs text-ink-400 block">Listed fare</span>
              </div>
              <div className="card p-5 rounded-2xl bg-white border border-paper-line shadow-xs">
                <span className="text-[10px] font-bold uppercase tracking-wider text-ink-400 block">💺 Seats</span>
                <span className="font-mono text-xl font-bold text-ink mt-1 block">
                  {bus.availableSeats == null ? "Check schedule" : `${bus.availableSeats} left`}
                </span>
                <span className="text-xs text-ink-400 font-semibold block">Availability shown for trip</span>
              </div>
            </div>

            <div className="card rounded-3xl border border-paper-line bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-1 text-base font-bold text-ink">✨ Amenities & features</h2>
              <p className="mb-4 text-xs text-ink-400">Only amenities listed for this service are shown.</p>
              {bus.amenities?.length ? (
                <ul className="flex flex-wrap gap-2">
                  {bus.amenities.map((amenity) => <li key={amenity} className="rounded-xl border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-900">{amenity}</li>)}
                </ul>
              ) : <p className="text-sm text-ink-400">No amenities are listed for this trip.</p>}
            </div>

            <div className="card space-y-3 rounded-3xl border border-paper-line bg-white p-5 shadow-sm sm:p-6">
              <h2 className="text-base font-bold text-ink">🧳 Before you travel</h2>
              <ul className="space-y-2 text-sm leading-relaxed text-ink-400">
                <li>Review the boarding and dropping options shown for this trip.</li>
                <li>Check the service terms and baggage information provided during booking.</li>
                <li>Use the tracking view when location data is available for this service.</li>
              </ul>
            </div>

            <div className="card rounded-3xl border border-paper-line bg-white p-5 shadow-sm sm:p-6">
              <h2 className="mb-1 text-base font-bold text-ink">🚌 Service information</h2>
              <p className="mb-4 text-xs text-ink-400">Details supplied for this listed trip.</p>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl border border-paper-line bg-paper/50 p-3.5"><span className="block text-[10px] font-bold uppercase tracking-wider text-ink-400">Service type</span><span className="mt-1 block text-xs font-bold text-ink">{bus.busType || "Not listed"}</span></div>
                <div className="rounded-2xl border border-paper-line bg-paper/50 p-3.5"><span className="block text-[10px] font-bold uppercase tracking-wider text-ink-400">Bus number</span><span className="mt-1 block text-xs font-bold text-ink">{bus.busNumber || "Not listed"}</span></div>
                <div className="col-span-2 rounded-2xl border border-paper-line bg-paper/50 p-3.5"><span className="block text-[10px] font-bold uppercase tracking-wider text-ink-400">Amenities</span><span className="mt-1 block text-xs font-bold text-ink">{bus.amenities?.length ? bus.amenities.join(" · ") : "No amenities listed"}</span></div>
              </div>
            </div>
          </div>
        )}

        {/* TAB 2: ROUTE & LIVE STATUS */}
        {activeTab === "live" && (
          <div className="card p-6 sm:p-8 rounded-3xl bg-white border border-paper-line shadow-sm">
            <div className="flex items-center justify-between pb-4 border-b border-paper-line mb-6">
              <div>
                <h2 className="text-base font-bold text-ink">Route stops & schedule</h2>
                <p className="text-xs text-ink-400 mt-0.5">Listed route stops and schedule details. Live location may not be available.</p>
              </div>
              <Link
                to={`/bus/${bus.id}/track`}
                className="btn-outline rounded-xl px-3.5 py-1.5 text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Track className="h-3.5 w-3.5 text-signal" />
                Check tracking 📡
              </Link>
            </div>

            {stops.length ? (
          <RouteTimeline stops={stops} showTimes={Boolean(bus.stops?.length)} />
            ) : (
              <p className="text-xs text-ink-400 text-center py-8">
                Search a route and travel date to see its scheduled stops.
              </p>
            )}
          </div>
        )}

        {/* TAB 3: BOARDING & DROPPING POINTS matching Screenshot 2026-10-14 182439.png */}
        {activeTab === "boarding" && (
          <div className="card p-6 sm:p-8 rounded-3xl bg-white border border-paper-line shadow-sm">
            {/* Pill Toggle matching Screenshot 2026-10-14 182439.png */}
            <div className="flex items-center gap-2 mb-6 max-w-sm mx-auto bg-paper-dim p-1 rounded-full">
              <button
                type="button"
                onClick={() => setPointType("boarding")}
                className={`flex-1 py-2 text-xs font-bold rounded-full transition-all ${
                  pointType === "boarding"
                    ? "bg-signal text-white shadow-sm"
                    : "text-ink-600 hover:text-ink"
                }`}
              >
                📍 Boarding point
              </button>
              <button
                type="button"
                onClick={() => setPointType("dropping")}
                className={`flex-1 py-2 text-xs font-bold rounded-full transition-all ${
                  pointType === "dropping"
                    ? "bg-signal text-white shadow-sm"
                    : "text-ink-600 hover:text-ink"
                }`}
              >
                🏁 Dropping point
              </button>
            </div>

            {/* Points list */}
            <div className="space-y-3">
              {(pointType === "boarding" ? boardingPoints : droppingPoints).map((point, idx) => {
                const isSelected = pointType === "boarding" ? selectedBoarding === idx : selectedDropping === idx;
                return (
                  <div
                    key={point.name || idx}
                    onClick={() => {
                      if (pointType === "boarding") setSelectedBoarding(idx);
                      else setSelectedDropping(idx);
                    }}
                    className={`p-4 sm:p-5 rounded-2xl border cursor-pointer transition-all flex items-center justify-between ${
                      isSelected
                        ? "border-signal bg-signal-dim/30 shadow-xs"
                        : "border-paper-line bg-white hover:border-signal/40"
                    }`}
                  >
                    <div className="flex items-center gap-4">
                      <div
                        className={`h-6 w-6 rounded-full border-2 flex items-center justify-center transition-all ${
                          isSelected ? "border-signal bg-signal text-white" : "border-paper-line bg-white"
                        }`}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <p className="text-sm sm:text-base font-bold text-ink">{point.name}</p>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-paper-dim text-ink-600">
                            Platform {idx + 1}
                          </span>
                        </div>
                        <p className="text-xs text-ink-400 mt-0.5">Gujarat ST Terminal Gate · Passenger Waiting Lobby</p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="font-mono text-base font-bold text-ink">{point.time || "07:30"}</p>
                      <span className="text-[10px] font-semibold text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full inline-block mt-0.5">
                        Scheduled
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
        </div>

        {/* Desktop Right Sidebar Card */}
        <div className="hidden lg:block sticky top-24">
            <div className="card p-6 sm:p-7 rounded-3xl bg-white border border-paper-line shadow-sm">
              <h3 className="text-base font-bold text-ink mb-1">Trip Summary 📋</h3>
              <p className="text-xs text-ink-400 mb-5">Authoritative route & schedule</p>

              <div className="space-y-4 pb-6 border-b border-paper-line">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-ink-400 uppercase font-semibold">Departure</p>
                    <p className="font-mono text-lg font-bold text-ink mt-0.5">{bus.departureTime || "—"}</p>
                    <p className="text-xs font-medium text-ink-600 truncate max-w-[140px]">{bus.from}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-ink-400 uppercase font-semibold">Arrival</p>
                    <p className="font-mono text-lg font-bold text-ink mt-0.5">{bus.arrivalTime || "—"}</p>
                    <p className="text-xs font-medium text-ink-600 truncate max-w-[140px]">{bus.to}</p>
                  </div>
                </div>

                <div className="rounded-2xl bg-paper/60 p-3.5 border border-paper-line space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-400 font-medium">Boarding at:</span>
                    <span className="font-bold text-ink truncate max-w-[180px]">{boardingPoints[selectedBoarding]?.name || bus.from}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-400 font-medium">Dropping at:</span>
                    <span className="font-bold text-ink truncate max-w-[180px]">{droppingPoints[selectedDropping]?.name || bus.to}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-400 font-medium">Bus type:</span>
                    <span className="font-bold text-ink">{bus.busType}</span>
                  </div>
                </div>

                <div className="flex items-baseline justify-between pt-2">
                  <div>
                    <span className="text-xs text-ink-400 font-medium">Base fare per seat</span>
                    <p className="text-xs text-emerald-600 font-semibold">{bus.availableSeats ? `${bus.availableSeats} seats remaining` : "Available"}</p>
                  </div>
                  <span className="font-mono text-2xl font-extrabold text-ink tnum">
                    {bus.fare != null ? `₹${bus.fare}` : "—"}
                  </span>
                </div>
              </div>

              <div className="pt-6 space-y-3">
                <Link
                  to={isSoldOut ? "#" : `/bus/${bus.id}/book`}
                  state={isSoldOut ? undefined : { bus }}
                  aria-disabled={isSoldOut}
                  onClick={(e) => isSoldOut && e.preventDefault()}
                  className={`btn-primary w-full rounded-2xl py-3.5 text-sm font-bold shadow-md hover:shadow-lg ${
                    isSoldOut ? "pointer-events-none opacity-40" : ""
                  }`}
                >
                  <BusMark className="h-4 w-4" />
                  <span>💺 Select seats & book</span>
                </Link>

                <Link
                  to={`/bus/${bus.id}/track`}
                  className="btn-outline w-full rounded-2xl py-3 text-sm font-bold"
                >
                  <Track className="h-4 w-4 text-signal" />
                  <span>📡 Track live bus</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Sticky Bottom Bar matching Screenshot 2026-10-14 182301.png */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-paper-line bg-white/95 backdrop-blur shadow-lg py-4 print:hidden">
        <div className="container-page flex items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-ink-400">
              {bus.from} → {bus.to}
            </p>
            <p className="text-xl sm:text-2xl font-extrabold text-ink font-mono tnum">
              {bus.fare != null ? `₹${bus.fare}` : "Fare unavailable"}
            </p>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to={`/bus/${bus.id}/track`}
              className="btn-outline rounded-xl px-5 py-3 text-sm font-bold"
            >
              <Track className="h-4 w-4" />
              <span>📡 Track bus</span>
            </Link>
            <Link
              to={isSoldOut ? "#" : `/bus/${bus.id}/book`}
              state={isSoldOut ? undefined : { bus }}
              aria-disabled={isSoldOut}
              onClick={(e) => isSoldOut && e.preventDefault()}
              className={`btn-primary rounded-xl px-7 py-3 text-sm font-bold shadow-md hover:shadow-lg ${
                isSoldOut ? "pointer-events-none opacity-40" : ""
              }`}
            >
              <BusMark className="h-4 w-4" />
              <span>🎟️ Book now</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
