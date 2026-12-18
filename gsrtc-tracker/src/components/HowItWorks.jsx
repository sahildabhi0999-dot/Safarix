import steps from "../data/steps.js";
import SectionTitle from "./SectionTitle.jsx";

export default function HowItWorks() {
  return (
    <section className="bg-paper-dim py-10 sm:py-14">
      <div className="container-page">
        <SectionTitle
          eyebrow="🧭 How it works"
          title="From search to seat in four steps ✨"
          description="Follow the route and booking details shown for the service you choose."
        />

        <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <div
                key={step.title}
                className="card flex flex-col gap-4 p-5 sm:p-6"
              >
                <div className="flex items-center justify-between">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-signal-dim font-mono text-xs font-semibold text-signal-ink tnum">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                  <Icon className="h-5 w-5 text-signal" />
                </div>
                <h3 className="text-base font-semibold text-ink">{step.title}</h3>
                <p className="text-sm leading-relaxed text-ink-400">{step.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
