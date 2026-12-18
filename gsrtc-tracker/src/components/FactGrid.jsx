export function FactGrid({ children, columnsClassName = "sm:grid-cols-3" }) {
  return (
    <div
      className={`overflow-hidden rounded-2xl border border-paper-line bg-paper-card shadow-card grid grid-cols-2 divide-x divide-y divide-paper-line ${columnsClassName} sm:divide-y-0`}
    >
      {children}
    </div>
  );
}

export function Fact({ label, value, valueClassName = "" }) {
  return (
    <div className="flex min-w-0 flex-col px-4 py-5 sm:px-6">
      <span className="text-xs font-semibold uppercase tracking-wider text-ink-400">{label}</span>
      <span className={`mt-1.5 font-mono text-base font-medium text-ink tnum ${valueClassName}`}>
        {value}
      </span>
    </div>
  );
}
