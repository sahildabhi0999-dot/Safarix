import { Link } from "react-router-dom";
import { CuteBusLogo } from "./icons.jsx";

const linkGroups = [
  {
    title: "Platform 🌐",
    links: [
      { label: "Home", to: "/", emoji: "🏠" },
      { label: "About us", to: "/about", emoji: "✨" },
      { label: "Contact", to: "/contact", emoji: "💬" },
      { label: "Search buses", to: "/search", emoji: "🔍" },
      { label: "Local bus tracking", to: "/local-bus", emoji: "🚌" },
    ],
  },
  {
    title: "Services ⚡",
    links: [
      { label: "Live tracking", to: "/local-bus", emoji: "📡" },
      { label: "Route planner", to: "/search", emoji: "🗺️" },
      { label: "Bookings", to: "/search", emoji: "🎟️" },
      { label: "Fare information", to: "/search", emoji: "🏷️" },
    ],
  },
  {
    title: "Support 🤝",
    links: [
      { label: "Help center", to: "/contact", emoji: "💡" },
      { label: "Report an issue", to: "/contact", emoji: "🛡️" },
      { label: "Lost & found", to: "/contact", emoji: "🎒" },
      { label: "FAQs", to: "/contact", emoji: "❓" },
    ],
  },
];

export default function Footer() {
  return (
    <footer className="safarix-footer border-t border-paper-line bg-navy-dark text-white print:hidden">
      <div className="container-page py-9 sm:py-11">
        <div className="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr]">
          <div className="flex flex-col gap-4 max-w-sm">
            <Link to="/" className="flex items-center gap-3">
              <CuteBusLogo className="h-10 w-10 shadow-sm" />
              <div className="flex flex-col">
                <span className="font-display text-xl font-extrabold tracking-tight text-white">Safarix</span>
                <span className="text-[10px] font-semibold uppercase tracking-wider text-blue-200 -mt-1">Smart Bus Transit</span>
              </div>
            </Link>
            <p className="text-sm leading-relaxed text-slate-300">
              Modern digital bus tracking and seamless seat booking across Gujarat. Built to make every bus journey easy, predictable, and transparent.
            </p>
          </div>

          {linkGroups.map((group) => (
            <div key={group.title} className="flex flex-col gap-4">
              <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-paper/55">
                {group.title}
              </h3>
              <ul className="flex flex-col gap-3">
                {group.links.map((link) => (
                    <li key={link.label}>
                      <Link
                        to={link.to}
                        className="text-sm text-paper/70 transition-colors duration-200 hover:text-paper inline-flex items-center gap-1.5"
                      >
                        {link.emoji && <span aria-hidden="true" className="text-xs">{link.emoji}</span>}
                        <span>{link.label}</span>
                      </Link>
                    </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-8 flex flex-col gap-4 border-t border-paper/10 pt-6 sm:flex-row sm:items-center sm:justify-between">
          <p className="max-w-2xl text-sm leading-relaxed text-paper/70">💬 Need help with a route or booking? Share the journey details using the Safarix contact form.</p>
          <div className="flex shrink-0 gap-4 text-sm font-semibold">
            <Link to="/contact#contact-form" className="text-blue-200 transition-colors hover:text-white">Contact us</Link>
            <Link to="/contact#contact-faq" className="text-blue-200 transition-colors hover:text-white">FAQs</Link>
          </div>
        </div>

        <div className="mt-6 border-t border-paper/10 pt-6 text-sm text-paper/55">
          <p>© {new Date().getFullYear()} Safarix. All rights reserved. 🚌 Happy journeys!</p>
        </div>
      </div>
    </footer>
  );
}
