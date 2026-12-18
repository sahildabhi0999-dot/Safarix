import PageHero from "../components/PageHero.jsx";
import { Link } from "react-router-dom";
import { Arrow, BusMark, Heart, Route, Select, Track } from "../components/icons.jsx";

const capabilities = [
  { icon: Track, emoji: "📍", title: "Smart bus tracking", description: "Open a listed trip to see its tracking details when location data is available for that service." },
  { icon: Select, emoji: "🎫", title: "Easy bus booking", description: "Compare listed services, select available seats, enter passenger details and follow the booking flow." },
  { icon: Heart, emoji: "💙", title: "Passenger convenience", description: "Keep account details, bookings and journey updates together so the next step is easy to find." },
];

export default function About() {
  return (
    <>
      <PageHero
        eyebrow="🚌 About Safarix"
        title="A clearer way to plan your bus journey"
        description="Safarix brings route search, seat booking and trip information into one place, helping passengers move from planning to boarding with less guesswork."
      />
      <section className="container-page py-8 sm:py-10">
        <div className="grid gap-6 rounded-3xl border border-blue-100 bg-gradient-to-br from-white via-blue-50 to-indigo-50 p-6 shadow-card sm:p-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-center">
          <div>
            <span className="kicker">✨ Welcome to Safarix</span>
            <h2 className="mt-2 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">One simple place for the journey ahead 🚌</h2>
            <p className="mt-3 max-w-2xl text-sm leading-7 text-ink-400 sm:text-base">Start with the route you need, review the services shown for your trip, and keep your booking details close. For local travel, browse routes and stops before you set out.</p>
          </div>
          <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
            {[["01", "Find a route 🔍", "Search by starting point and destination."], ["02", "Choose a service 💺", "Review the trip details and seats shown."], ["03", "Stay informed 📱", "Return to your booking and tracking details."]].map(([number, title, detail]) => (
              <div key={number} className="flex items-start gap-3 rounded-2xl border border-white bg-white/85 p-3.5">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-blue-100 font-mono text-xs font-bold text-blue-800">{number}</span>
                <div><h3 className="text-sm font-bold text-ink">{title}</h3><p className="mt-0.5 text-xs leading-relaxed text-ink-400">{detail}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page pb-8 sm:pb-10">
        <div className="grid gap-4 md:grid-cols-2">
          <article className="rounded-3xl border border-blue-100 bg-white/95 p-6 shadow-card sm:p-7">
            <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-blue-50 text-2xl">🎯</span>
            <h2 className="text-xl font-extrabold text-ink">Our mission 🎯</h2>
            <p className="mt-2 text-sm leading-7 text-ink-400">Make bus travel easier to understand by bringing route choices, booking steps and trip information into a clear passenger experience.</p>
          </article>
          <article className="rounded-3xl border border-indigo-100 bg-gradient-to-br from-indigo-50 to-white p-6 shadow-card sm:p-7">
            <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-2xl shadow-sm">🌍</span>
            <h2 className="text-xl font-extrabold text-ink">Our vision 🌍</h2>
            <p className="mt-2 text-sm leading-7 text-ink-400">A more connected public-transit experience where people can make informed travel plans with the information available for their route.</p>
          </article>
        </div>
      </section>

      <section className="bg-gradient-to-b from-blue-50/80 to-white py-9 sm:py-11">
        <div className="container-page">
          <div className="mb-6 max-w-2xl">
            <span className="kicker">🧭 What makes Safarix different?</span>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">🌟 Why choose Safarix?</h2>
            <p className="mt-2 text-sm font-semibold text-blue-800">Useful details, connected in one flow.</p>
            <p className="mt-2 text-sm leading-6 text-ink-400">The tools are organized around the decisions passengers make before and during a trip.</p>
          </div>
          <div className="grid gap-4 md:grid-cols-3">
            {capabilities.map(({ icon: Icon, emoji, title, description }) => (
              <article key={title} className="rounded-2xl border border-blue-100 bg-white p-5 shadow-card transition-shadow hover:shadow-lift sm:p-6">
                <div className="flex items-center justify-between"><span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-blue-100 to-indigo-100 text-blue-800"><Icon className="h-5 w-5" /></span><span className="text-xl" aria-hidden="true">{emoji}</span></div>
                <h3 className="mt-4 text-base font-bold text-ink">{title}</h3>
                <p className="mt-2 text-sm leading-6 text-ink-400">{description}</p>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-8 sm:py-10">
        <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-navy-dark via-navy to-blue-700 px-6 py-7 text-white shadow-lift sm:px-9 sm:py-8">
          <div className="relative z-10 flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="max-w-2xl">
              <span className="text-xs font-bold uppercase tracking-[0.16em] text-blue-200">💙 Our commitment</span>
              <h2 className="mt-2 text-2xl font-extrabold text-white sm:text-3xl">Make every step easier to follow ✨</h2>
              <p className="mt-2 text-sm leading-6 text-blue-100">We focus on clear route details, a straightforward booking flow and helpful travel information—while showing live status only where it is available.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link to="/search" className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-navy transition hover:bg-blue-50">Explore buses 🔍 <Arrow className="h-4 w-4" /></Link>
              <Link to="/contact" className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/30 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-white/10"><BusMark className="h-4 w-4" /> Contact Safarix 💬</Link>
            </div>
          </div>
          <span aria-hidden="true" className="pointer-events-none absolute -bottom-10 right-4 opacity-10"><Route className="h-44 w-44" /></span>
        </div>
      </section>
    </>
  );
}
