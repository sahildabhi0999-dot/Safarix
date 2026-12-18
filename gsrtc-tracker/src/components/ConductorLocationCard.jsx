import { useCallback, useEffect, useRef, useState } from "react";
import LiveLocationMap from "./LiveLocationMap.jsx";
import { updateAssignedTripLocation } from "../utils/conductorApi.js";

const AUTO_SHARE_MIN_INTERVAL_MS = 10000;

function formatGeolocationError(err) {
  if (err?.code === 1) {
    return "Location permission was denied. Allow it in your browser settings and try again.";
  }
  if (err?.code === 2 || err?.code === 3) {
    return "The device could not determine a location. Try again when GPS/location is available.";
  }
  return err?.message || "Unable to share this trip location.";
}

function toCoordinatesPayload(position) {
  const rawSpeed = position?.coords?.speed;
  const speedKmh =
    typeof rawSpeed === "number" && Number.isFinite(rawSpeed) && rawSpeed >= 0
      ? Math.round(rawSpeed * 3.6 * 10) / 10
      : 0;
  return {
    latitude: position.coords.latitude,
    longitude: position.coords.longitude,
    speedKmh,
  };
}

export default function ConductorLocationCard({ scheduleId, busNumber, running, routeLabel = "" }) {
  const [locationSaving, setLocationSaving] = useState(false);
  const [autoSharing, setAutoSharing] = useState(false);
  const [lastShared, setLastShared] = useState(null);
  const [locationMessage, setLocationMessage] = useState("");
  const [locationError, setLocationError] = useState("");
  const lastAutoSentAtRef = useRef(0);
  const sendingRef = useRef(false);

  const pushPosition = useCallback(
    async (position) => {
      if (!scheduleId || sendingRef.current) return;
      sendingRef.current = true;
      setLocationSaving(true);
      setLocationError("");
      try {
        const payload = toCoordinatesPayload(position);
        const response = await updateAssignedTripLocation(scheduleId, payload);
        const data = response?.data || payload;
        setLastShared({
          latitude: data.latitude,
          longitude: data.longitude,
          speedKmh: data.speedKmh ?? payload.speedKmh,
          timestamp: data.timestamp || new Date().toISOString(),
        });
        const at = new Date(data.timestamp || Date.now()).toLocaleTimeString("en-IN");
        setLocationMessage(`Location shared at ${at}.`);
      } catch (err) {
        setLocationError(formatGeolocationError(err));
      } finally {
        sendingRef.current = false;
        setLocationSaving(false);
      }
    },
    [scheduleId],
  );

  const handleShareOnce = async () => {
    if (!scheduleId || !running || locationSaving) return;
    setLocationError("");
    setLocationMessage("");
    if (!navigator.geolocation) {
      setLocationError("This browser does not provide device location.");
      return;
    }
    setLocationSaving(true);
    try {
      const position = await new Promise((resolve, reject) =>
        navigator.geolocation.getCurrentPosition(resolve, reject, {
          enableHighAccuracy: true,
          maximumAge: 10000,
          timeout: 15000,
        }),
      );
      await pushPosition(position);
    } catch (err) {
      setLocationError(formatGeolocationError(err));
      setLocationSaving(false);
    }
  };

  useEffect(() => {
    if (!running) {
      setAutoSharing(false);
      return undefined;
    }
    if (!autoSharing || !scheduleId) return undefined;
    if (!navigator.geolocation) {
      setLocationError("This browser does not provide device location.");
      setAutoSharing(false);
      return undefined;
    }

    const watchId = navigator.geolocation.watchPosition(
      (position) => {
        const now = Date.now();
        if (now - lastAutoSentAtRef.current < AUTO_SHARE_MIN_INTERVAL_MS) return;
        lastAutoSentAtRef.current = now;
        void pushPosition(position);
      },
      (err) => {
        setLocationError(formatGeolocationError(err));
        if (err?.code === 1) setAutoSharing(false);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 15000 },
    );

    return () => {
      navigator.geolocation.clearWatch(watchId);
    };
  }, [autoSharing, pushPosition, running, scheduleId]);

  return (
    <div className="card flex flex-col justify-between gap-5 p-6 sm:p-8">
      <div className="flex flex-col gap-2 rule-b pb-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xs font-bold uppercase tracking-[0.14em] text-ink-400">Location sharing 📡</h2>
          {autoSharing && running && (
            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
              Auto-sharing GPS
            </span>
          )}
        </div>
        <p className="text-xs text-ink-400">
          Share this device’s GPS location for the active trip so passengers and admins can track the bus live on the map.
        </p>
      </div>

      {running ? (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => void handleShareOnce()}
              disabled={locationSaving}
              className="btn-primary w-fit disabled:opacity-40"
            >
              {locationSaving ? "Getting location…" : "📡 Share Current Location"}
            </button>
            <button
              type="button"
              onClick={() => {
                lastAutoSentAtRef.current = 0;
                setAutoSharing((prev) => !prev);
              }}
              className={autoSharing ? "btn-danger w-fit" : "btn-outline w-fit"}
            >
              {autoSharing ? "⏹ Stop Live Auto-Share" : "▶ Start Live Auto-Share"}
            </button>
          </div>
          {locationMessage && (
            <p role="status" className="text-xs font-medium text-status-success">
              {locationMessage}
            </p>
          )}
          {locationError && (
            <p role="alert" className="text-xs font-medium text-status-error">
              {locationError}
            </p>
          )}
          {lastShared && (
            <LiveLocationMap
              heightClass="h-48 sm:h-56"
              markers={[
                {
                  id: scheduleId,
                  latitude: lastShared.latitude,
                  longitude: lastShared.longitude,
                  title: busNumber ? `Bus ${busNumber}` : "Assigned Bus",
                  subtitle: routeLabel || (lastShared.speedKmh ? `${lastShared.speedKmh} km/h` : "Current GPS report"),
                  badge: busNumber || "BUS",
                },
              ]}
            />
          )}
        </div>
      ) : (
        <p className="text-xs text-ink-400">Start the assigned trip to enable live GPS location sharing.</p>
      )}
    </div>
  );
}
