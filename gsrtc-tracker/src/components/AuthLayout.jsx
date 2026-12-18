import { Link } from "react-router-dom";
import { Arrow, Search, Track, Select, CuteBusLogo } from "./icons.jsx";

const highlights = [
  { icon: Search, text: "Search listed bus routes" },
  { icon: Track, text: "Check trip tracking when location data is available" },
  { icon: Select, text: "Choose your own seats before you pay" },
];

const passengerHighlights = [
  { iconName: "pin", text: "📍 Track live buses" },
  { iconName: "ticket", text: "🎟️ Book tickets in a few clicks" },
  { iconName: "shield", text: "🛡️ Keep every journey secure" },
];

function AuthLucideIcon({ name, className = "h-5 w-5" }) {
  const icons = {
    bus: (
      <>
        <path d="M3 6.5h18v9.8a2.7 2.7 0 0 1-2.7 2.7H5.7A2.7 2.7 0 0 1 3 16.3z" />
        <path d="m5.2 6 .6-2.2A2.4 2.4 0 0 1 8.1 2h7.8a2.4 2.4 0 0 1 2.3 1.8l.6 2.2" />
        <path d="M8 7v5m8-5v5M3 12h18M5 19v2m14-2v2" />
        <circle cx="7.5" cy="15.5" r=".8" />
        <circle cx="16.5" cy="15.5" r=".8" />
      </>
    ),
    user: (
      <>
        <path d="M20 21a8 8 0 0 0-16 0" />
        <circle cx="12" cy="8" r="4" />
      </>
    ),
    pin: (
      <>
        <path d="M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Z" />
        <circle cx="12" cy="10" r="2.5" />
      </>
    ),
    ticket: (
      <>
        <path d="M2 9a3 3 0 0 0 0 6v3a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-3a3 3 0 0 1 0-6V6a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2z" />
        <path d="M13 5v2m0 4v2m0 4v2" />
      </>
    ),
    shield: (
      <>
        <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Z" />
        <path d="m9 12 2 2 4-4" />
      </>
    ),
  };

  return (
    <svg
      aria-hidden="true"
      className={className}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {icons[name] || icons.bus}
    </svg>
  );
}

export default function AuthLayout({
  eyebrow,
  title,
  description,
  children,
  highlights: items = highlights,
  maxWidthClassName = "max-w-xl",
  variant = "default",
  showTopBrand = false,
  matchPanels = false,
  formLogoOnly = false,
  formTitle,
  formDescription,
  formIcon = "bus",
}) {
  const isWide = maxWidthClassName === "max-w-2xl";
  const isPassenger = variant === "passenger";
  const hasMatchedPanels = matchPanels;
  const hasTopBrand = isPassenger || showTopBrand;
  const visibleHighlights = isPassenger ? passengerHighlights : items;

  return (
    <section className={`auth-shell ${isPassenger ? "auth-shell--passenger" : ""} ${hasMatchedPanels ? "auth-shell--matched" : ""}`}>
      <div className="container-page">
        <div className={`auth-layout mx-auto ${isWide ? "auth-layout--wide" : ""} ${isPassenger ? "auth-layout--passenger" : ""} ${hasMatchedPanels ? "auth-layout--matched" : ""}`}>
          <aside className="auth-story">
            {hasTopBrand ? (
              <Link to="/" aria-label="Safarix home" className="auth-story__brand">
                <CuteBusLogo className="h-12 w-12" />
                <span className="auth-story__brand-copy"><strong>Safarix</strong><small>SMART BUS TRANSIT</small></span>
              </Link>
            ) : (
              <Link to="/" className="auth-back">
                <Arrow className="h-4 w-4 rotate-180" />
                Back to home
              </Link>
            )}

            <div className={`auth-story__main ${isPassenger ? "auth-story__main--passenger" : ""}`}>
              {!hasTopBrand && <CuteBusLogo className="h-14 w-14" />}
              <span className="auth-story__eyebrow"><span aria-hidden="true">{isPassenger ? "✨" : "🚌"}</span> {eyebrow}</span>
              <h1>{title}</h1>
              <p>{description}</p>
            </div>

            <ul className="auth-highlights">
              {visibleHighlights.map(({ icon: Icon, iconName, text }) => (
                <li key={text}>
                  <span>{Icon ? <Icon className="h-4 w-4" /> : <AuthLucideIcon name={iconName} className="h-4 w-4" />}</span>
                  {text}
                </li>
              ))}
            </ul>
          </aside>

          <div className="auth-form-card card">
            {formLogoOnly ? (
              <div className="auth-form-card__logo" aria-hidden="true">
                <CuteBusLogo className="h-10 w-10" />
              </div>
            ) : formTitle && (
              <div className="auth-form-card__heading">
                <span className="auth-form-card__badge"><AuthLucideIcon name={formIcon} className="h-6 w-6" /></span>
                <h2>{formTitle}</h2>
                {formDescription && <p>{formDescription}</p>}
              </div>
            )}
            {children}
          </div>
        </div>
      </div>
    </section>
  );
}
