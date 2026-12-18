const STEPS = [
  { label: "Find a bus", emoji: "🔍" },
  { label: "Choose seats", emoji: "💺" },
  { label: "Passengers", emoji: "👤" },
  { label: "Review", emoji: "📋" },
  { label: "Payment", emoji: "💳" },
];

export default function BookingProgress({ currentStep }) {
  return (
    <nav aria-label="Booking progress" className="booking-progress">
      {STEPS.map((item, index) => {
        const step = index + 1;
        const state = step < currentStep ? "complete" : step === currentStep ? "active" : "upcoming";
        return (
          <div
            key={item.label}
            className="booking-progress__step"
            data-state={state}
            aria-current={state === "active" ? "step" : undefined}
          >
            <span className="booking-progress__number" aria-hidden="true">
              {state === "complete" ? "✓" : step}
            </span>
            <span className="booking-progress__label">
              <span aria-hidden="true" className="mr-1">{item.emoji}</span>
              {item.label}
            </span>
          </div>
        );
      })}
    </nav>
  );
}
