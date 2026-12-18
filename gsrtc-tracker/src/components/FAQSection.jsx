import { useState } from "react";
import { ChevronDown } from "./icons.jsx";
import faqs from "../data/faqs.js";
import SectionTitle from "./SectionTitle.jsx";

export default function FAQSection() {
  const [openIndex, setOpenIndex] = useState(0);

  return (
    <section className="bg-paper-dim py-10 sm:py-12">
      <div className="container-page">
        <div id="contact-faq" className="scroll-mt-24"><SectionTitle eyebrow="💬 Helpful answers" title="Common questions ❓" /></div>

        <div className="mt-12 max-w-4xl rule-t">
          {faqs.map((faq, index) => {
            const isOpen = openIndex === index;
            return (
              <div key={faq.question} className="rule-b">
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? -1 : index)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-4 py-5 min-h-[44px] text-left"
                >
                  <span className="text-sm sm:text-base font-medium text-ink">{faq.question}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-ink-400 transition-transform duration-200 ${
                      isOpen ? "rotate-180 text-ink" : ""
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-5 text-sm leading-relaxed text-ink-400">{faq.answer}</p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
