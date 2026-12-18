import features from "../data/features.js";
import SectionTitle from "./SectionTitle.jsx";

export default function Features() {
  return (
    <section className="container-page py-10 sm:py-14">
      <SectionTitle
        eyebrow="🚌 Safarix tools"
        title="🧭 Plan and manage your trip"
        description="🎫 Find the passenger tools for route search, service details, seat selection and trip information."
      />

      <div className="mt-10 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {features.map((feature, index) => {
          const Icon = feature.icon;
          return (
            <div
              key={feature.title}
              className="card flex flex-col gap-4 p-5 sm:p-6"
            >
              <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-signal-dim font-mono text-sm font-semibold text-signal-ink tnum">
                {String(index + 1).padStart(2, "0")}
              </span>
              <div className="flex items-center gap-3">
                <Icon className="h-5 w-5 shrink-0 text-signal" />
                <h3 className="text-lg font-semibold text-ink">{feature.title}</h3>
              </div>
              <p className="max-w-lg text-sm leading-relaxed text-ink-400 sm:text-base">
                {feature.description}
              </p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
