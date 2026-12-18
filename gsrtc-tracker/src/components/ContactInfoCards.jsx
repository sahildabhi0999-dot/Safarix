import { Link } from "react-router-dom";
import { Route, Search, Shield } from "./icons.jsx";

const items = [
  {
    icon: Route,
    title: "Route questions 🗺️",
    description: "Share the start, destination and travel date so your question has useful context.",
    link: "/search",
    action: "Search routes 🔍",
  },
  {
    icon: Search,
    title: "Booking help 🎫",
    description: "For a booking issue, include the reference shown in your Safarix account.",
    link: "/profile/bookings",
    action: "View my bookings 🎟️",
  },
  {
    icon: Shield,
    title: "A note about contact details ℹ️",
    description: "A public phone number, support email and office address are not configured for this site. Please use the form on this page.",
    link: "#contact-form",
    action: "Open contact form 📝",
  },
];

export default function ContactInfoCards() {
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
      {items.map(({ icon: Icon, title, description, link, action }) => (
        <article key={title} className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 p-4 shadow-sm sm:p-5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-100 text-blue-800"><Icon className="h-5 w-5" /></span>
          <div className="mt-3">
            <h3 className="text-sm font-bold text-ink">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-ink-400">{description}</p>
            <Link to={link} className="mt-3 inline-flex min-h-9 items-center text-xs font-bold text-signal hover:underline">{action}<span className="ml-1" aria-hidden="true">→</span></Link>
          </div>
        </article>
      ))}
    </div>
  );
}
