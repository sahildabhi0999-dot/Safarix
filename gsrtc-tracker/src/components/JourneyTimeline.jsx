import journey from "../data/journey.js";
import SectionTitle from "./SectionTitle.jsx";

export default function JourneyTimeline() {
  return (
    <section className="bg-paper-dim py-10 sm:py-12">
      <div className="container-page">
        <SectionTitle
          eyebrow="🧭 Journey guide"
          title="A clear flow from search to travel ✨"
          description="Use these steps to move from choosing a route to keeping your trip information handy."
        />

        <div className="mt-14 rule-t">
          {journey.map((item) => (
            <div
              key={item.year}
              className="grid grid-cols-1 gap-2 rule-b py-7 sm:grid-cols-[120px_1fr] sm:gap-8 sm:py-8"
            >
              <span className="font-mono text-2xl font-medium text-ink tnum">{item.year}</span>
              <div>
                <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                <p className="mt-1 max-w-md text-sm leading-relaxed text-ink-400">
                  {item.description}
                </p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
