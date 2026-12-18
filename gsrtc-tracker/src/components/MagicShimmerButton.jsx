/**
 * Safarix adaptation of Magic UI's legacy Shimmer Button.
 * Uses CSS only, so it stays compatible with the app's React 18 / Tailwind 3 stack.
 */
export default function MagicShimmerButton({ className = "", children, ...buttonProps }) {
  return (
    <button
      {...buttonProps}
      className={`magic-shimmer-button btn-primary ${className}`.trim()}
    >
      <span className="relative z-10 inline-flex items-center justify-center gap-2">
        {children}
      </span>
    </button>
  );
}
