const TIPS = [
  { emoji: "📍", label: "Before you book", title: "Check your boarding point", text: "Make sure the selected start and destination match the stops you need." },
  { emoji: "💺", label: "While choosing", title: "Review the seat details", text: "Confirm your selected seats and passenger information before continuing to payment." },
  { emoji: "🎫", label: "After booking", title: "Keep your trip reference", text: "Your booking page is the place to return for the details saved with your journey." },
];

export default function OffersCoupons() {
  return (
    <section className="container-page py-8 sm:py-10">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="kicker">🧳 Helpful travel tips</span>
          <h2 className="mt-1 text-xl font-extrabold text-ink sm:text-2xl">A smoother trip starts with a few checks ✨</h2>
        </div>
        <span className="text-xs font-semibold text-ink-400">💡 Keep your journey details close</span>
      </div>
      <div className="grid gap-3 md:grid-cols-3">
        {TIPS.map(({ emoji, label, title, text }) => (
          <article key={title} className="rounded-2xl border border-blue-100 bg-gradient-to-br from-white to-blue-50/70 p-5 shadow-sm">
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-signal"><span className="text-lg" aria-hidden="true">{emoji}</span>{label}</div>
            <h3 className="mt-3 text-base font-bold text-ink">{title}</h3>
            <p className="mt-1 text-sm leading-6 text-ink-400">{text}</p>
          </article>
        ))}
      </div>
    </section>
  );
}
