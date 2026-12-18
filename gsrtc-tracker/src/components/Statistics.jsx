const JOURNEY_STEPS = [
  { emoji: "🗺️", title: "Search a route", description: "Choose a starting point, destination and travel date." },
  { emoji: "💺", title: "Review the service", description: "Compare the trip details and seats shown for your route." },
  { emoji: "🎫", title: "Keep your booking", description: "Use your account to return to the booking details you saved." },
  { emoji: "📍", title: "Check trip updates", description: "Tracking details appear when location information is available." },
];

export default function Statistics() {
  return (
    <section className="bg-gradient-to-r from-navy-dark via-navy to-navy-light py-8 text-white sm:py-10">
      <div className="container-page">
        <div className="mb-5 border-b border-white/15 pb-4">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-200">🧳 Travel information</span>
          <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-white sm:text-3xl">A few helpful steps before you go ✨</h2>
        </div>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {JOURNEY_STEPS.map(({ emoji, title, description }) => (
            <article key={title} className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-sm">
              <span className="text-xl" aria-hidden="true">{emoji}</span>
              <h3 className="mt-2 text-sm font-bold text-white">{title}</h3>
              <p className="mt-1 text-xs leading-relaxed text-blue-100/80">{description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
