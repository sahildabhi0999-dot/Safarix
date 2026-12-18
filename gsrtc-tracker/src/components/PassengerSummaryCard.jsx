export default function PassengerSummaryCard({ seatLabel, passenger }) {
  return (
    <div className="rule-b py-6">
      <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-ink-400">
        💺 Seat <span className="font-mono text-ink">{seatLabel}</span>
      </h3>
      <div className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-5">
        <SummaryField label="Name 👤" value={passenger.fullName} />
        <SummaryField label="Age 🎂" value={passenger.age} />
        <SummaryField label="Gender 👥" value={passenger.gender} />
        <SummaryField label="Mobile 📞" value={passenger.mobile} />
        <SummaryField label="Email 📧" value={passenger.email} />
      </div>
    </div>
  );
}

function SummaryField({ label, value }) {
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-wide text-ink-400">{label}</p>
      <p className="mt-0.5 truncate text-sm text-ink">{value}</p>
    </div>
  );
}
