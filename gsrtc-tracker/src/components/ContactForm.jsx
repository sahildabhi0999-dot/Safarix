import { useState } from "react";
import { Send, Check } from "./icons.jsx";
import apiClient from "../utils/apiClient.js";

const initialState = { name: "", email: "", phone: "", subject: "", message: "" };

export default function ContactForm() {
  const [values, setValues] = useState(initialState);
  const [submitted, setSubmitted] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSending(true);
    try {
      await apiClient.post("/contact", values);
      setSubmitted(true);
    } catch (err) {
      setError(err.message || "Unable to send your message. Please try again.");
    } finally {
      setSending(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-paper-line bg-paper-card px-4 py-3.5 text-sm font-semibold text-ink placeholder:text-ink-400/70 transition-[border-color,box-shadow] duration-200 focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none";

  if (submitted) {
    return (
      <div className="card flex flex-col items-start gap-4 p-6 sm:p-8">
        <Check className="h-8 w-8 text-status-success" />
        <div>
          <p className="text-lg font-semibold text-ink">Thanks for reaching out</p>
          <p className="mt-1 text-sm text-ink-400">
            This form currently shows a local confirmation and is not connected to a support inbox yet.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setSubmitted(false);
            setValues(initialState);
          }}
          className="mt-2 text-sm font-semibold text-ink underline underline-offset-4"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-5 sm:grid-cols-2">
      <div className="flex flex-col gap-2">
        <label htmlFor="name" className="text-sm font-medium text-ink">
          Full name 👤
        </label>
        <input
          id="name"
          name="name"
          type="text"
          required
          placeholder="Aarav Shah"
          value={values.name}
          onChange={handleChange}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="email" className="text-sm font-medium text-ink">
          Email address 📧
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          placeholder="aarav@email.com"
          value={values.email}
          onChange={handleChange}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="phone" className="text-sm font-medium text-ink">
          Phone number 📞
        </label>
        <input
          id="phone"
          name="phone"
          type="tel"
          placeholder="+91 98765 43210"
          value={values.phone}
          onChange={handleChange}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-2">
        <label htmlFor="subject" className="text-sm font-medium text-ink">
          Subject 📝
        </label>
        <input
          id="subject"
          name="subject"
          type="text"
          placeholder="Route or booking question"
          value={values.subject}
          onChange={handleChange}
          className={inputClass}
        />
      </div>

      <div className="sm:col-span-2 flex flex-col gap-2">
        <label htmlFor="message" className="text-sm font-medium text-ink">
          Message 💬
        </label>
        <textarea
          id="message"
          name="message"
          required
          rows={5}
          placeholder="Tell us what's going on..."
          value={values.message}
          onChange={handleChange}
          className={`${inputClass} resize-none`}
        />
      </div>

      <div className="sm:col-span-2">
        {error && <p role="alert" className="mb-3 text-sm font-semibold text-status-error">{error}</p>}
        <button type="submit" disabled={sending} className="btn-primary w-full sm:w-auto disabled:opacity-60">
          {sending ? "Sending…" : "Send message 🚀"}
          <Send className="h-4 w-4" />
        </button>
      </div>
    </form>
  );
}
