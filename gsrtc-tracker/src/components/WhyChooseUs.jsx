import { Heart, Route, Search, Select, Track } from "./icons.jsx";

const VALUE_PROPS = [
  {
    icon: Search,
    emoji: "🗺️",
    title: "Find listed routes",
    description: "Search by starting city, destination and travel date to review the services available in Safarix.",
    badge: "🔍 Route search",
  },
  {
    icon: Track,
    emoji: "📍",
    title: "Check trip status",
    description: "Open a trip’s tracking view when live location information is available for that service.",
    badge: "📡 When available",
  },
  {
    icon: Select,
    emoji: "💺",
    title: "Choose a seat",
    description: "Review the seat map for a listed service and select from the seats shown as available.",
    badge: "💺 Seat selection",
  },
  {
    icon: Heart,
    emoji: "🎫",
    title: "Keep trip details handy",
    description: "Return to your account to review saved booking and passenger details.",
    badge: "🎟️ My bookings",
  },
];

export default function WhyChooseUs() {
  return (
    <section className="bg-gradient-to-b from-blue-50/80 to-white py-8 sm:py-10">
      <div className="container-page">
        <div className="mb-6 max-w-2xl">
          <span className="kicker">✨ Safarix travel tools</span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">Useful travel details in one place 🌟</h2>
          <p className="mt-2 text-sm text-ink-400">Explore the route, booking and trip information available for your journey.</p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {VALUE_PROPS.map(({ icon: Icon, emoji, title, description, badge }) => (
            <article key={title} className="card flex flex-col justify-between border border-blue-100 bg-white p-5 shadow-sm transition-shadow hover:shadow-card sm:p-6">
              <div>
                <div className="flex items-center justify-between">
                  <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 text-signal"><Icon className="h-5 w-5" /></span>
                  <span className="text-xl" aria-hidden="true">{emoji}</span>
                </div>
                <h3 className="mt-4 text-base font-bold text-ink">{title}</h3>
                <p className="mt-2 text-xs leading-relaxed text-ink-400">{description}</p>
              </div>
              <div className="mt-4 flex items-center gap-2 border-t border-paper-line pt-3 text-[11px] font-semibold text-ink-400">
                <Route className="h-3.5 w-3.5 text-signal" /> {badge}
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
