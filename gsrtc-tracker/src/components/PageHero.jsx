import { BusMark } from "./icons.jsx";

export default function PageHero({ eyebrow, title, description, compact = false }) {
  return (
    <section className={`page-intro ${compact ? "page-intro--compact" : ""}`}>
      <div className="container-page">
        <div className="page-intro__panel">
          <div className="page-intro__copy">
            {eyebrow && <span className="page-intro__eyebrow">{eyebrow}</span>}
            <h1>{title}</h1>
            {description && <p>{description}</p>}
          </div>
          <div className="page-intro__mark" aria-hidden="true">
            <span className="page-intro__mark-orbit" />
            <BusMark className="h-12 w-12" />
            <span className="page-intro__mark-caption">SAFARIX</span>
          </div>
        </div>
      </div>
    </section>
  );
}
