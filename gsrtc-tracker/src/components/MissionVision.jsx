import { Target, Eye } from "./icons.jsx";

const blocks = [
  {
    icon: Target,
    label: "Our mission 🎯",
    text: "Make bus journeys easier to plan by putting route choices, booking steps and trip details into a clear passenger experience.",
  },
  {
    icon: Eye,
    label: "Our vision 🌍",
    text: "A public-transit experience where people can make informed plans using the route and trip information available to them.",
  },
];

export default function MissionVision() {
  return (
    <section className="container-page py-10 sm:py-12">
      <div className="grid grid-cols-1 divide-y divide-paper-line rule-t rule-b sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        {blocks.map((block) => {
          const Icon = block.icon;
          return (
            <div key={block.label} className="flex flex-col gap-4 py-10 sm:px-10 sm:py-12 sm:first:pl-0">
              <Icon className="h-6 w-6 text-signal" />
              <h3 className="text-lg font-semibold text-ink">{block.label}</h3>
              <p className="max-w-md text-base leading-relaxed text-ink-400">{block.text}</p>
            </div>
          );
        })}
      </div>
    </section>
  );
}
