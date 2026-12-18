import { useState } from "react";
import apiClient from "../utils/apiClient.js";

// Sends an SOS alert to the depot admins with the passenger's location when the browser allows it.
export default function SosButton({ booking }) {
  const [step, setStep] = useState("idle"); // idle | confirm | sending | sent
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const getPosition = () => new Promise((resolve) => {
    if (!navigator.geolocation) return resolve(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 30000 },
    );
  });

  const send = async () => {
    setError(""); setStep("sending");
    try {
      const position = await getPosition();
      await apiClient.post("/users/sos", { bookingId: booking?.id, message: message.trim(), ...(position || {}) });
      setStep("sent");
    } catch (err) { setError(err.message || "Unable to send SOS. Call 112 if this is an emergency."); setStep("confirm"); }
  };

  if (step === "sent") return <p role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-xs text-emerald-800">SOS sent. The depot has been alerted. For life-threatening emergencies also call 112.</p>;
  if (step === "idle") return <button type="button" onClick={() => setStep("confirm")} className="rounded-xl bg-status-error px-4 py-2 text-xs font-bold text-white">🆘 SOS</button>;
  return (
    <div role="group" aria-label="Confirm SOS" className="rounded-2xl border border-status-error/40 bg-white p-4 text-xs">
      <p className="font-bold text-status-error">Send an emergency alert?</p>
      <p className="mt-1 text-ink-400">Your booking and current location (if allowed) will be shared with the depot. For life-threatening emergencies call 112.</p>
      <input value={message} maxLength={500} onChange={(e) => setMessage(e.target.value)} placeholder="What is happening? (optional)" aria-label="SOS message" className="mt-3 w-full rounded-xl border border-paper-line px-3 py-2 text-xs focus:border-navy focus:outline-none" />
      {error && <p role="alert" className="mt-2 text-status-error">{error}</p>}
      <div className="mt-3 flex gap-2">
        <button type="button" disabled={step === "sending"} onClick={send} className="rounded-xl bg-status-error px-4 py-2 font-bold text-white disabled:opacity-60">{step === "sending" ? "Sending…" : "Send SOS now"}</button>
        <button type="button" disabled={step === "sending"} onClick={() => setStep("idle")} className="btn-outline rounded-xl px-4 py-2 font-bold">Cancel</button>
      </div>
    </div>
  );
}
