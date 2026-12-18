import values from "../data/values.js";
import SectionTitle from "./SectionTitle.jsx";

export default function CoreValues() {
  return (
    <section className="container-page py-10 sm:py-12">
      <SectionTitle eyebrow="💙 Our approach" title="What guides how we build ✨" />

      <div className="mt-12 grid grid-cols-1 divide-y divide-paper-line rule-t sm:grid-cols-2">
        {values.map((value) => {
          const Icon = value.icon;
          return (
            <div
              key={value.title}
              className="flex items-start gap-4 py-6 sm:odd:pr-8 sm:even:pl-8 rule-b sm:even:border-l sm:even:border-paper-line"
            >
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-signal" />
              <div>
                <h3 className="mb-1 text-base font-semibold text-ink">{value.title}</h3>
                <p className="text-sm leading-relaxed text-ink-400">{value.description}</p>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
