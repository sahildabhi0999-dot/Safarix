import { Male, Female, User } from "./icons.jsx";

export default function PassengerFormCard({ seatLabel, passenger, errors = {}, onChange, onBlur }) {
  const idFor = (field) => `${field}-${seatLabel}`;

  const genders = [
    { id: "Male", label: "Male", icon: Male },
    { id: "Female", label: "Female", icon: Female },
    { id: "Other", label: "Other", icon: User },
  ];

  return (
    <div className="card p-6 rounded-3xl border border-paper-line bg-white shadow-sm mb-6">
      <div className="flex items-center justify-between pb-4 border-b border-paper-line mb-5">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <span>Passenger 👤</span>
          <span className="px-2.5 py-0.5 rounded-full bg-signal-dim text-signal font-mono text-xs font-bold">
            Seat {seatLabel}
          </span>
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {/* Full Name */}
        <div className="sm:col-span-2 flex flex-col gap-1.5">
          <label htmlFor={idFor("fullName")} className="text-xs font-bold uppercase tracking-wider text-ink-600">
            Full name * 📝
          </label>
          <input
            id={idFor("fullName")}
            name="fullName"
            type="text"
            value={passenger.fullName || ""}
            onChange={(e) => onChange("fullName", e.target.value)}
            onBlur={() => onBlur("fullName")}
            placeholder="Enter passenger name"
            className={`w-full rounded-xl border px-4 py-3 text-sm font-semibold text-ink transition-all ${
              errors.fullName
                ? "border-status-error bg-red-50/20"
                : "border-paper-line bg-paper/30 focus:border-signal focus:bg-white focus:outline-none"
            }`}
          />
          {errors.fullName && <p className="text-xs text-status-error font-medium">{errors.fullName}</p>}
        </div>

        {/* Age */}
        <div className="flex flex-col gap-1.5">
          <label htmlFor={idFor("age")} className="text-xs font-bold uppercase tracking-wider text-ink-600">
            Age * 🎂
          </label>
          <input
            id={idFor("age")}
            name="age"
            type="number"
            min={1}
            max={120}
            value={passenger.age || ""}
            onChange={(e) => onChange("age", e.target.value)}
            onBlur={() => onBlur("age")}
            placeholder="Enter age (e.g. 28)"
            className={`w-full rounded-xl border px-4 py-3 text-sm font-semibold text-ink transition-all ${
              errors.age
                ? "border-status-error bg-red-50/20"
                : "border-paper-line bg-paper/30 focus:border-signal focus:bg-white focus:outline-none"
            }`}
          />
          {errors.age && <p className="text-xs text-status-error font-medium">{errors.age}</p>}
        </div>

        {/* Gender Pill Buttons matching Screenshot 2026-10-14 182447.png */}
        <div className="flex flex-col gap-1.5">
          <label className="text-xs font-bold uppercase tracking-wider text-ink-600">
            Gender * 👥
          </label>
          <div className="grid grid-cols-3 gap-2">
            {genders.map(({ id, label, icon: Icon }) => {
              const isSelected = passenger.gender === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    onChange("gender", id);
                    onBlur("gender");
                  }}
                  className={`flex items-center justify-center gap-1.5 py-3 px-2 rounded-xl border text-xs font-bold transition-all ${
                    isSelected
                      ? "bg-signal text-white border-signal shadow-sm"
                      : "bg-paper/30 border-paper-line text-ink-600 hover:border-signal/50"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${isSelected ? "text-white" : "text-ink-400"}`} />
                  <span>{label}</span>
                </button>
              );
            })}
          </div>
          {errors.gender && <p className="text-xs text-status-error font-medium">{errors.gender}</p>}
        </div>
      </div>
    </div>
  );
}
