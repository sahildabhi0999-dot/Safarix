import { Link } from "react-router-dom";
import PageHero from "../components/PageHero.jsx";
import ContactForm from "../components/ContactForm.jsx";
import ContactInfoCards from "../components/ContactInfoCards.jsx";
import FAQSection from "../components/FAQSection.jsx";

export default function Contact() {
  return (
    <>
      <PageHero
        eyebrow="📞 Contact Safarix"
        title="Tell us how we can help"
        description="Need help understanding a route, booking step or account page? Share the details below and we’ll point you to the right place."
      />

      <section className="container-page pb-8 sm:pb-10">
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[1.1fr_0.9fr]">
          <div id="contact-form" className="scroll-mt-24 rounded-3xl border border-blue-100 bg-white/95 p-5 shadow-card sm:p-7">
            <div className="mb-5">
              <span className="kicker">💬 Send a message</span>
              <h2 className="mt-1 text-xl font-extrabold text-ink sm:text-2xl">What would you like help with? 💬</h2>
              <p className="mt-1 text-sm text-ink-400">Include a route, travel date or booking reference when it helps explain the issue.</p>
            </div>
            <ContactForm />
          </div>

          <div className="flex flex-col gap-4">
            <ContactInfoCards />
            <div className="rounded-3xl border border-blue-100 bg-white/95 p-5 shadow-card">
              <h3 className="text-base font-extrabold text-ink">Travelling as a group? 👥</h3>
              <p className="mt-1 text-sm text-ink-400">Colleges, offices and tour groups can request buses for 10 or more passengers.</p>
              <Link to="/group-booking" className="btn-primary mt-3 inline-flex">Request a group booking</Link>
            </div>
          </div>
        </div>
      </section>

      <FAQSection />
    </>
  );
}
