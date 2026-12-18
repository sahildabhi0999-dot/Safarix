import { useState } from "react";
import apiClient from "../utils/apiClient.js";
import { describeRefund, formatInr, isCancellableStatus } from "../utils/cancellationUtils.js";

// Cancel flow: fetch the refund quote, show it, then confirm. Reports the
// cancelled booking fields back through `onCancelled` so the page can update.
export default function CancelBookingButton({ booking, onCancelled, className = "" }) {
  const [step, setStep] = useState("idle"); // idle | loading | confirm | working | done
  const [quote, setQuote] = useState(null);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState(null);

  if (!isCancellableStatus(booking.status) && step !== "done") return null;

  const open = async () => {
    setError("");
    setStep("loading");
    try {
      const response = await apiClient.get(`/bookings/${booking.id}/cancellation-quote`);
      setQuote(response?.data || null);
      setStep(response?.data?.cancellable ? "confirm" : "idle");
      if (!response?.data?.cancellable) setError("This journey has already departed and cannot be cancelled.");
    } catch (err) {
      setError(err.message || "Unable to check cancellation terms.");
      setStep("idle");
    }
  };

  const confirm = async () => {
    setError("");
    setStep("working");
    try {
      const response = await apiClient.post(`/bookings/${booking.id}/cancel`, { reason: reason.trim() });
      setResult(response?.data || null);
      setStep("done");
      onCancelled?.(response?.data);
    } catch (err) {
      setError(err.message || "Unable to cancel this booking.");
      setStep("confirm");
    }
  };

  if (step === "done") {
    const refund = result?.refund;
    return (
      <div role="status" className={`rounded-2xl border border-status-error/30 bg-white p-4 text-xs ${className}`}>
        <p className="font-bold text-status-error">Booking cancelled</p>
        <p className="mt-1 text-ink-400">
          {describeRefund(refund)}
        </p>
      </div>
    );
  }

  if (step === "confirm" || step === "working") {
    return (
      <div className={`rounded-2xl border border-paper-line bg-white p-4 text-xs ${className}`} role="group" aria-label="Confirm cancellation">
        <p className="font-bold text-ink">Cancel booking {booking.pnr}?</p>
        <p className="mt-1 text-ink-400">{quote?.policy}</p>
        <p className="mt-2 font-mono font-bold text-ink">
          Refund: {formatInr(quote?.refundAmount)} {quote?.paidAmount ? `of ${formatInr(quote.paidAmount)} (${quote.refundPercent}%)` : ""}
        </p>
        <label className="mt-3 block text-ink-400" htmlFor={`cancel-reason-${booking.id}`}>Reason (optional)</label>
        <input
          id={`cancel-reason-${booking.id}`}
          value={reason}
          maxLength={200}
          onChange={(event) => setReason(event.target.value)}
          className="mt-1 w-full rounded-xl border border-paper-line px-3 py-2 text-xs focus:border-navy focus:outline-none"
        />
        {error && <p role="alert" className="mt-2 text-status-error">{error}</p>}
        <div className="mt-3 flex gap-2">
          <button type="button" disabled={step === "working"} onClick={confirm} className="btn-primary rounded-xl px-4 py-2 text-xs font-bold disabled:opacity-60">
            {step === "working" ? "Cancelling…" : "Yes, cancel booking"}
          </button>
          <button type="button" disabled={step === "working"} onClick={() => setStep("idle")} className="btn-outline rounded-xl px-4 py-2 text-xs font-bold">
            Keep booking
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <button type="button" onClick={open} disabled={step === "loading"} className="rounded-xl border border-status-error px-4 py-2 text-xs font-bold text-status-error hover:bg-status-error/5 disabled:opacity-60">
        {step === "loading" ? "Checking…" : "Cancel booking"}
      </button>
      {error && <p role="alert" className="mt-2 text-xs text-status-error">{error}</p>}
    </div>
  );
}
