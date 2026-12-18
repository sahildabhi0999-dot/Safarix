/**
 * A small, purpose-built icon set for GSRTC Live.
 *
 * Style rules (kept deliberately consistent, and deliberately NOT Lucide):
 * - 24x24 grid, square line caps/joins — reads closer to transit wayfinding
 *   pictograms (DOT/AIGA symbol signs) than a generic rounded icon font.
 * - 1.6px stroke by default. Fill is used for exactly one thing: a small
 *   solid CIRCLE marking a fixed point — a wheel's contact point, a pin's
 *   location, a live position, a target's center (BusMark, Pin, Track,
 *   Target). Nothing else is ever filled — no solid arrows, wedges, or
 *   blocks — so a filled shape always means "this is a point," never
 *   "this icon happens to look bolder."
 * - Every icon here is referenced by at least one component; nothing is kept
 *   "just in case."
 */

const base = {
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.6,
  strokeLinecap: "square",
  strokeLinejoin: "miter",
};

function Svg({ children, className, strokeWidth, ...props }) {
  return (
    <svg
      {...base}
      strokeWidth={strokeWidth || base.strokeWidth}
      className={className}
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

export function BusMark(props) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="6" width="17" height="11" />
      <line x1="3.5" y1="10.5" x2="20.5" y2="10.5" />
      <line x1="9" y1="6" x2="9" y2="10.5" />
      <circle cx="7" cy="19.5" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="17" cy="19.5" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function Menu(props) {
  return (
    <Svg {...props}>
      <line x1="4" y1="7" x2="20" y2="7" />
      <line x1="4" y1="12" x2="20" y2="12" />
      <line x1="4" y1="17" x2="20" y2="17" />
    </Svg>
  );
}

export function Close(props) {
  return (
    <Svg {...props}>
      <line x1="5" y1="5" x2="19" y2="19" />
      <line x1="19" y1="5" x2="5" y2="19" />
    </Svg>
  );
}

export function Pin(props) {
  return (
    <Svg {...props}>
      <path d="M12 21c4-4.6 7-8.2 7-11.6C19 5.4 15.9 3 12 3S5 5.4 5 9.4C5 12.8 8 16.4 12 21Z" />
      <circle cx="12" cy="9.3" r="1.7" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function Clock(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <line x1="12" y1="7.4" x2="12" y2="12" />
      <line x1="12" y1="12" x2="15.2" y2="13.6" />
    </Svg>
  );
}

export function Search(props) {
  return (
    <Svg {...props}>
      <circle cx="10.8" cy="10.8" r="6.3" />
      <line x1="15.3" y1="15.3" x2="20.5" y2="20.5" />
    </Svg>
  );
}

export function Select(props) {
  return (
    <Svg {...props}>
      <rect x="4" y="4" width="16" height="16" />
      <path d="M8.5 8.5 15 12 12 13.5 10.5 16 8.5 8.5Z" />
    </Svg>
  );
}

export function Track(props) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="3.5" width="17" height="17" />
      <rect x="8" y="8" width="8" height="8" />
      <circle cx="12" cy="12" r="1.3" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function Map(props) {
  return (
    <Svg {...props}>
      <path d="M4 6.5 9 4.5 15 6.5 20 4.5V17.5L15 19.5 9 17.5 4 19.5V6.5Z" />
      <line x1="9" y1="4.5" x2="9" y2="17.5" />
      <line x1="15" y1="6.5" x2="15" y2="19.5" />
    </Svg>
  );
}

export function Bell(props) {
  return (
    <Svg {...props}>
      <path d="M6 16V10.5C6 7.2 8.4 4.8 12 4.8s6 2.4 6 5.7V16l1.6 2.2H4.4L6 16Z" />
      <path d="M10 19.5a2 2 0 0 0 4 0" />
    </Svg>
  );
}

export function Shield(props) {
  return (
    <Svg {...props}>
      <path d="M12 3.5 19 6v6c0 4.4-3 7.4-7 8.5-4-1.1-7-4.1-7-8.5V6l7-2.5Z" />
      <path d="M9 12l2 2 4-4.2" />
    </Svg>
  );
}

export function Compass(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8.2" />
      <path d="M14.6 9.4 13 13l-3.6 1.6L11 11l3.6-1.6Z" />
    </Svg>
  );
}

export function Route(props) {
  return (
    <Svg {...props}>
      <circle cx="5" cy="6" r="1.7" />
      <circle cx="19" cy="18" r="1.7" />
      <path d="M6.6 6.8 12 9l5.4 3.2" strokeDasharray="1.5 3.2" />
    </Svg>
  );
}

export function Send(props) {
  return (
    <Svg {...props}>
      <path d="M4 12 20 4.5 14 20l-2.5-6.5L4 12Z" />
    </Svg>
  );
}

export function Check(props) {
  return (
    <Svg {...props}>
      <path d="M4.5 12.5 9.5 17.5 19.5 6.5" />
    </Svg>
  );
}

export function Phone(props) {
  return (
    <Svg {...props}>
      <path d="M7 3.5h3l1.2 4-2 1.6a11 11 0 0 0 5.7 5.7l1.6-2 4 1.2v3c0 1.1-.9 2-2 2A15.5 15.5 0 0 1 5 5.5c0-1.1.9-2 2-2Z" />
    </Svg>
  );
}

export function Mail(props) {
  return (
    <Svg {...props}>
      <rect x="3.5" y="5.5" width="17" height="13" />
      <path d="M4 6.5 12 12.5 20 6.5" />
    </Svg>
  );
}

export function ChevronDown(props) {
  return (
    <Svg {...props}>
      <path d="M5.5 8.5 12 15l6.5-6.5" />
    </Svg>
  );
}

export function Target(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="0.9" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function Eye(props) {
  return (
    <Svg {...props}>
      <path d="M3 12s3.4-6 9-6 9 6 9 6-3.4 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.4" />
    </Svg>
  );
}

export function EyeOff(props) {
  return (
    <Svg {...props}>
      <path d="M3 12s3.4-6 9-6 9 6 9 6-3.4 6-9 6-9-6-9-6Z" />
      <circle cx="12" cy="12" r="2.4" />
      <line x1="4" y1="20" x2="20" y2="4" />
    </Svg>
  );
}

export function People(props) {
  return (
    <Svg {...props}>
      <circle cx="8.5" cy="8" r="2.5" />
      <circle cx="16" cy="9" r="2" />
      <path d="M3.5 19.5c0-3 2.2-5 5-5s5 2 5 5" />
      <path d="M14.5 19.5c0-2.3 1.5-4 4-4s3.5 1.6 3.7 3.6" />
    </Svg>
  );
}

export function Building(props) {
  return (
    <Svg {...props}>
      <rect x="5" y="3.5" width="10" height="17" />
      <rect x="15" y="9" width="4.5" height="11.5" />
      <line x1="7.5" y1="7" x2="12.5" y2="7" />
      <line x1="7.5" y1="10.5" x2="12.5" y2="10.5" />
      <line x1="7.5" y1="14" x2="12.5" y2="14" />
    </Svg>
  );
}

export function Truck(props) {
  return (
    <Svg {...props}>
      <rect x="2.5" y="8" width="11" height="8" />
      <path d="M13.5 11h4l3 3v2h-7v-5Z" />
      <circle cx="7" cy="18" r="1.5" />
      <circle cx="16.5" cy="18" r="1.5" />
    </Svg>
  );
}

export function Bolt(props) {
  return (
    <Svg {...props}>
      <path d="M13 3 5 13.5h5.5L11 21l8-11h-5.5L13 3Z" />
    </Svg>
  );
}

export function Heart(props) {
  return (
    <Svg {...props}>
      <path d="M12 20s-7.5-4.5-9.3-9C1.4 7.8 3 4.8 6.2 4.4 8.5 4.1 10.6 5.4 12 7.4c1.4-2 3.5-3.3 5.8-3 3.2.4 4.8 3.4 3.5 6.6C19.5 15.5 12 20 12 20Z" />
    </Svg>
  );
}

export function Arrow(props) {
  return (
    <Svg {...props}>
      <line x1="4" y1="12" x2="19" y2="12" />
      <path d="M13.5 6.5 19 12l-5.5 5.5" />
    </Svg>
  );
}

export function Swap(props) {
  return (
    <Svg {...props}>
      <line x1="4" y1="8.5" x2="17" y2="8.5" />
      <path d="M13.5 4.5 17.5 8.5 13.5 12.5" />
      <line x1="20" y1="15.5" x2="7" y2="15.5" />
      <path d="M10.5 11.5 6.5 15.5 10.5 19.5" />
    </Svg>
  );
}

export function Star({ filled = false, className, ...props }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
      {...props}
    >
      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
    </svg>
  );
}

export function Wifi(props) {
  return (
    <Svg {...props}>
      <path d="M5 12.5a10 10 0 0 1 14 0" strokeLinecap="round" />
      <path d="M8.5 16a5 5 0 0 1 7 0" strokeLinecap="round" />
      <circle cx="12" cy="19" r="1.2" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function Plug(props) {
  return (
    <Svg {...props}>
      <rect x="7" y="9" width="10" height="9" rx="2" />
      <line x1="9.5" y1="5" x2="9.5" y2="9" />
      <line x1="14.5" y1="5" x2="14.5" y2="9" />
      <line x1="12" y1="18" x2="12" y2="21" />
    </Svg>
  );
}

export function Calendar(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="4" width="18" height="18" rx="2" />
      <line x1="16" y1="2" x2="16" y2="6" strokeLinecap="round" />
      <line x1="8" y1="2" x2="8" y2="6" strokeLinecap="round" />
      <line x1="3" y1="10" x2="21" y2="10" />
      <circle cx="8" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="12" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="14" r="1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function User(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="7" r="4" />
      <path d="M5.5 20.5a6.5 6.5 0 0 1 13 0" strokeLinecap="round" />
    </Svg>
  );
}

export function Male(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="6" r="3" />
      <path d="M9 11h6v7a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2v-7Z" />
      <line x1="10" y1="16" x2="10" y2="22" strokeLinecap="round" />
      <line x1="14" y1="16" x2="14" y2="22" strokeLinecap="round" />
    </Svg>
  );
}

export function Female(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="6" r="3" />
      <path d="M12 10l-4 6h8l-4-6Z" />
      <line x1="10" y1="16" x2="10" y2="22" strokeLinecap="round" />
      <line x1="14" y1="16" x2="14" y2="22" strokeLinecap="round" />
    </Svg>
  );
}

export function Wallet(props) {
  return (
    <Svg {...props}>
      <rect x="2" y="6" width="20" height="14" rx="2" />
      <path d="M2 10h20" />
      <rect x="15" y="12" width="4" height="3" rx="1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function QrCode(props) {
  return (
    <Svg {...props}>
      <rect x="3" y="3" width="7" height="7" rx="1" />
      <rect x="5" y="5" width="3" height="3" fill="currentColor" stroke="none" />
      <rect x="14" y="3" width="7" height="7" rx="1" />
      <rect x="16" y="5" width="3" height="3" fill="currentColor" stroke="none" />
      <rect x="3" y="14" width="7" height="7" rx="1" />
      <rect x="5" y="16" width="3" height="3" fill="currentColor" stroke="none" />
      <line x1="14" y1="14" x2="14" y2="14.01" strokeWidth={3} strokeLinecap="round" />
      <line x1="18" y1="14" x2="20" y2="14" strokeLinecap="round" />
      <line x1="14" y1="18" x2="14" y2="20" strokeLinecap="round" />
      <line x1="18" y1="18" x2="21" y2="21" strokeLinecap="round" />
    </Svg>
  );
}

export function SteeringWheel(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="9" />
      <circle cx="12" cy="12" r="2.5" />
      <line x1="12" y1="3" x2="12" y2="9.5" />
      <line x1="3.5" y1="15" x2="9.8" y2="13.2" />
      <line x1="20.5" y1="15" x2="14.2" y2="13.2" />
    </Svg>
  );
}

export function Sliders(props) {
  return (
    <Svg {...props}>
      <line x1="4" y1="6" x2="20" y2="6" strokeLinecap="round" />
      <circle cx="9" cy="6" r="2" fill="white" stroke="currentColor" strokeWidth={1.8} />
      <line x1="4" y1="12" x2="20" y2="12" strokeLinecap="round" />
      <circle cx="16" cy="12" r="2" fill="white" stroke="currentColor" strokeWidth={1.8} />
      <line x1="4" y1="18" x2="20" y2="18" strokeLinecap="round" />
      <circle cx="7" cy="18" r="2" fill="white" stroke="currentColor" strokeWidth={1.8} />
    </Svg>
  );
}

export function Luggage(props) {
  return (
    <Svg {...props}>
      <rect x="6" y="8" width="12" height="13" rx="2" />
      <path d="M9 8V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v3" />
      <line x1="6" y1="13" x2="18" y2="13" />
      <circle cx="9" cy="22" r="1" fill="currentColor" stroke="none" />
      <circle cx="15" cy="22" r="1" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function SunCloud(props) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={props.className || "h-5 w-5"} aria-hidden="true">
      <circle cx="9" cy="8" r="4" fill="#FBBF24" />
      <path
        d="M6.5 17.5a4.5 4.5 0 0 1 1-8.9 5.5 5.5 0 0 1 9.8 2.4 4 4 0 0 1 2.2 7.5H6.5Z"
        fill="#93C5FD"
        stroke="#3B82F6"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ArrowUpRight(props) {
  return (
    <Svg {...props}>
      <line x1="7" y1="17" x2="17" y2="7" strokeLinecap="round" />
      <polyline points="7 7 17 7 17 17" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function ConcentricCircle(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="12" r="8" strokeWidth={2} />
      <circle cx="12" cy="12" r="3.5" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function DotsVertical(props) {
  return (
    <Svg {...props}>
      <circle cx="12" cy="6" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
      <circle cx="12" cy="18" r="1.4" fill="currentColor" stroke="none" />
    </Svg>
  );
}

export function Share(props) {
  return (
    <Svg {...props}>
      <circle cx="18" cy="5" r="2.5" />
      <circle cx="6" cy="12" r="2.5" />
      <circle cx="18" cy="19" r="2.5" />
      <line x1="8.2" y1="10.8" x2="15.8" y2="6.2" />
      <line x1="8.2" y1="13.2" x2="15.8" y2="17.8" />
    </Svg>
  );
}

export function Train(props) {
  return (
    <Svg {...props}>
      <rect x="4" y="3" width="16" height="15" rx="3" />
      <line x1="4" y1="11" x2="20" y2="11" />
      <circle cx="8" cy="15" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="16" cy="15" r="1.2" fill="currentColor" stroke="none" />
      <path d="M7 21l2-3h6l2 3" strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

export function Metro(props) {
  return (
    <Svg {...props}>
      <rect x="5" y="4" width="14" height="14" rx="2" />
      <line x1="5" y1="9" x2="19" y2="9" />
      <circle cx="8" cy="14" r="1" fill="currentColor" stroke="none" />
      <circle cx="16" cy="14" r="1" fill="currentColor" stroke="none" />
      <line x1="7" y1="18" x2="5" y2="21" strokeLinecap="round" />
      <line x1="17" y1="18" x2="19" y2="21" strokeLinecap="round" />
    </Svg>
  );
}

export function CuteBusLogo({ className = "h-8 w-8" }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true">
      <rect width="100" height="100" rx="28" fill="#1E60E8" />
      {/* Bus Body */}
      <rect x="25" y="24" width="50" height="46" rx="14" fill="#FFFFFF" />
      {/* Windshield */}
      <rect x="31" y="30" width="38" height="20" rx="7" fill="#1E60E8" />
      {/* Steering wheel notch in windshield */}
      <circle cx="56" cy="45" r="4.5" fill="none" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="10 5" />
      {/* Yellow Headlights */}
      <circle cx="34" cy="57" r="4.5" fill="#FBBF24" />
      <circle cx="66" cy="57" r="4.5" fill="#FBBF24" />
      {/* Happy Smile */}
      <path d="M44 56 Q50 62 56 56" fill="none" stroke="#1E293B" strokeWidth="2.8" strokeLinecap="round" />
      {/* Wheels */}
      <rect x="32" y="70" width="8" height="6" rx="2" fill="#1E293B" />
      <rect x="60" y="70" width="8" height="6" rx="2" fill="#1E293B" />
    </svg>
  );
}
