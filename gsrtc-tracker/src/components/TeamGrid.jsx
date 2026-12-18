import team from "../data/team.js";
import SectionTitle from "./SectionTitle.jsx";

export default function TeamGrid() {
  return (
    <section className="container-page py-10 sm:py-12">
      <SectionTitle
        eyebrow="✨ Passenger experience"
        title="Built around your journey"
        description="The Safarix pages bring together the details passengers need at each step of a trip."
      />

      <div className="mt-14 grid grid-cols-2 divide-x divide-y divide-paper-line rule-t rule-b sm:grid-cols-4 sm:divide-y-0">
        {team.map((member) => (
          <div key={member.name} className="flex flex-col items-start gap-4 px-5 py-8 sm:px-6">
            <span className="flex h-12 w-12 items-center justify-center bg-ink font-mono text-sm font-medium text-paper">
              {member.initials}
            </span>
            <div>
              <p className="text-sm font-semibold text-ink">{member.name}</p>
              <p className="mt-0.5 text-xs text-ink-400">{member.role}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
