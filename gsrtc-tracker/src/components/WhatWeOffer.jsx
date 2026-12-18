import { People, Building, Truck } from "./icons.jsx";
import SectionTitle from "./SectionTitle.jsx";

const offerings = [
  {
    icon: People,
    title: "For passengers 👤",
    description:
      "Search listed routes, review service details and continue through the booking flow.",
  },
  {
    icon: Building,
    title: "For local journeys 🚌",
    description:
      "Browse local routes and stops, then check bus details where tracking information is available.",
  },
  {
    icon: Truck,
    title: "For trip planning 🗺️",
    description:
      "Keep passenger, seat and booking information together through the journey steps.",
  },
];

export default function WhatWeOffer() {
  return (
    <section className="bg-paper-dim py-10 sm:py-12">
      <div className="container-page">
        <SectionTitle
          eyebrow="🚌 What we offer"
          title="Tools for everyday bus trips ✨"
          description="Safarix brings together route search, local route browsing, booking and trip details in one passenger-facing platform."
        />

        <div className="mt-14 grid grid-cols-1 divide-y divide-paper-line rule-t rule-b sm:grid-cols-3 sm:divide-x sm:divide-y-0">
          {offerings.map((item) => {
            const Icon = item.icon;
            return (
              <div key={item.title} className="flex flex-col gap-4 py-8 sm:px-8 sm:py-10 sm:first:pl-0">
                <Icon className="h-6 w-6 text-ink-600" />
                <h3 className="text-base font-semibold text-ink">{item.title}</h3>
                <p className="text-sm leading-relaxed text-ink-400">{item.description}</p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
