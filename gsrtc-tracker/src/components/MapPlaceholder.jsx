import { Pin } from "./icons.jsx";

export default function MapPlaceholder() {
  return (
    <div className="relative h-56 sm:h-64 w-full border border-ink bg-ink">
      <svg
        className="absolute inset-0 h-full w-full opacity-[0.15]"
        viewBox="0 0 400 200"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <defs>
          <pattern id="mapGrid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#F4F2EC" strokeWidth="0.5" />
          </pattern>
        </defs>
        <rect width="400" height="200" fill="url(#mapGrid)" />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 px-6 text-center">
        <Pin className="h-6 w-6 text-signal" />
        <p className="text-sm font-medium text-paper">Safarix route map 🗺️</p>
        <p className="text-xs text-paper/55">Map details will appear when a route is selected</p>
      </div>
    </div>
  );
}
