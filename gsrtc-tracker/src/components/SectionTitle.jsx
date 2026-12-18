/**
 * Section heading used across Home / About / Contact.
 * Editorial default: left-aligned, set against the grid, not centered
 * marketing copy floating in the middle of the page.
 */
export default function SectionTitle({ eyebrow, title, description, align = "left", light = false }) {
  const alignment = align === "center" ? "items-center text-center mx-auto" : "items-start text-left";

  return (
    <div className={`flex flex-col ${alignment} gap-4 max-w-xl`}>
      {eyebrow && <span className={`kicker ${light ? "text-paper/70" : ""}`}>{eyebrow}</span>}
      <h2
        className={`text-[1.9rem] sm:text-[2.4rem] font-bold leading-[1.12] tracking-tight ${
          light ? "text-paper" : "text-ink"
        }`}
      >
        {title}
      </h2>
      {description && (
        <p className={`text-base leading-relaxed ${light ? "text-paper/70" : "text-ink-400"}`}>
          {description}
        </p>
      )}
    </div>
  );
}
