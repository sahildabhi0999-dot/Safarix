// "Journey confirmed" scene: success badge → ticket slides in with a bus → an
// orange CONFIRMED stamp lands → a few restrained sparks. ~1.5 s, CSS only
// (keyframes live in index.css). `animate=false` renders the finished scene
// with no motion (refresh / replay suppressed). Purely presentational.

const SPARK_ANGLES = Array.from({ length: 12 }, (_, i) => i * 30);

export default function BookingCelebration({ animate, muted, onToggleMuted }) {
  return (
    <section className="container-page pt-20 sm:pt-24 print:hidden" aria-label="Booking confirmed">
      <div className={`celebrate flex flex-col items-center text-center ${animate ? "" : "celebrate-static"}`}>
        <svg
          viewBox="0 0 240 160"
          className="celebrate-svg h-auto w-full max-w-[300px] overflow-visible"
          aria-hidden="true"
          focusable="false"
        >
          <circle className="c-ring" cx="120" cy="40" r="24" fill="none" stroke="#2368DE" strokeWidth="2" />

          {/* Ticket */}
          <g className="c-ticket">
            <path
              d="M20 56 H220 V88 a8 8 0 0 0 0 16 V136 H20 V104 a8 8 0 0 0 0 -16 Z"
              className="fill-paper-card stroke-paper-line"
              strokeWidth="1.5"
            />
            <line x1="172" y1="60" x2="172" y2="132" className="stroke-paper-line" strokeWidth="1.5" strokeDasharray="3 4" />
            {/* Bus */}
            <g className="c-bus">
              <rect x="34" y="76" width="60" height="30" rx="4" className="fill-ink" />
              <rect x="40" y="82" width="12" height="9" className="fill-paper-card" />
              <rect x="56" y="82" width="12" height="9" className="fill-paper-card" />
              <rect x="72" y="82" width="12" height="9" className="fill-paper-card" />
              <rect x="90" y="96" width="4" height="5" className="fill-signal" />
              <circle cx="48" cy="107" r="5" className="fill-ink stroke-paper-card" strokeWidth="2" />
              <circle cx="80" cy="107" r="5" className="fill-ink stroke-paper-card" strokeWidth="2" />
            </g>
            {/* Route lines + barcode stub */}
            <rect x="106" y="68" width="52" height="5" className="fill-paper-line" />
            <rect x="106" y="79" width="38" height="5" className="fill-paper-line" />
            <rect x="106" y="90" width="46" height="5" className="fill-paper-line" />
            {[182, 188, 192, 198, 202].map((x, i) => (
              <rect key={x} x={x} y="72" width={i % 2 ? 2 : 3} height="48" className="fill-ink-400" opacity="0.65" />
            ))}
            {/* Stamp */}
            <g transform="rotate(-8 132 116)">
              <g className="c-stamp">
                <rect x="92" y="104" width="80" height="24" rx="3" fill="#FFFDF8" fillOpacity="0.9" stroke="#B84A08" strokeWidth="2.5" />
                <text
                  x="132"
                  y="120"
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight="800"
                  letterSpacing="1"
                  fill="#B84A08"
                  style={{ fontFamily: "Archivo, system-ui, sans-serif" }}
                >
                  CONFIRMED
                </text>
              </g>
            </g>
          </g>

          {/* Success badge */}
          <g className="c-circle">
            <circle cx="120" cy="40" r="24" fill="#2368DE" />
            <path
              className="c-check"
              d="M109 40 l8 8 l14 -15"
              fill="none"
              stroke="#FFFFFF"
              strokeWidth="4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </g>

          {/* Sparks */}
          {SPARK_ANGLES.map((angle, i) => (
            <g key={angle} transform={`rotate(${angle} 120 40)`}>
              <line
                className={`c-spark ${i % 2 ? "stroke-ink-400" : "stroke-signal"}`}
                x1="120"
                y1={i % 2 ? 6 : 2}
                x2="120"
                y2={i % 2 ? 0 : -6}
                strokeWidth="2.5"
                strokeLinecap="round"
              />
            </g>
          ))}
        </svg>

        <p role="status" className="c-title mt-4 font-display text-3xl font-bold tracking-tight text-ink sm:text-4xl">
          🎉 Your journey is confirmed!
        </p>

        <button
          type="button"
          onClick={onToggleMuted}
          aria-pressed={muted}
          className="c-sub mt-3 inline-flex min-h-[44px] items-center gap-2 px-3 text-xs font-medium text-ink-400 underline-offset-4 transition-colors duration-200 hover:text-ink hover:underline"
        >
          Confirmation sound: {muted ? "🔇 off" : "🔊 on"}
        </button>
      </div>
    </section>
  );
}
