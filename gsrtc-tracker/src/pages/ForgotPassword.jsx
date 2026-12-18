import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import AuthLayout from "../components/AuthLayout.jsx";
import { TextField, PasswordField, SubmitButton } from "../components/FormControls.jsx";
import apiClient from "../utils/apiClient.js";
import { isValidResetPassword } from "../utils/cancellationUtils.js";

// One page, two steps: request a reset link, then (via ?token=) choose a new password.
export default function ForgotPassword() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") || "";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [devLink, setDevLink] = useState("");
  const [done, setDone] = useState(false);

  const requestLink = async (event) => {
    event.preventDefault();
    setError(""); setNotice(""); setBusy(true);
    try {
      const response = await apiClient.post("/auth/forgot-password", { email: email.trim() });
      setNotice(response?.message || "If an account exists for that email, a reset link has been sent.");
      // Only present when the backend runs outside production (no email service yet).
      if (response?.devResetToken) setDevLink(`/forgot-password?token=${response.devResetToken}`);
    } catch (err) { setError(err.message || "Unable to start the reset. Please try again."); }
    finally { setBusy(false); }
  };

  const saveNewPassword = async (event) => {
    event.preventDefault();
    setError("");
    const problem = isValidResetPassword(password, confirm);
    if (problem) return setError(problem);
    setBusy(true);
    try {
      await apiClient.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (err) { setError(err.message || "Unable to reset your password."); }
    finally { setBusy(false); }
  };

  return (
    <AuthLayout eyebrow="Account recovery 🔑" title={token ? "Choose a new password" : "Forgot your password?"} description={token ? "Pick a new password for your passenger account." : "Enter your account email and we will send you a reset link."}>
      {done ? (
        <div role="status" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          Password updated. <Link to="/login" className="font-bold underline">Sign in</Link> with your new password.
        </div>
      ) : token ? (
        <form onSubmit={saveNewPassword} noValidate className="flex flex-col gap-4" aria-label="Reset password">
          <PasswordField id="new-password" label="New password 🔒" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          <PasswordField id="confirm-password" label="Confirm new password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
          {error && <p role="alert" className="text-sm font-semibold text-status-error">{error}</p>}
          <SubmitButton isLoading={busy} loadingLabel="Saving…" className="w-full py-4 text-base rounded-xl font-bold">Update password</SubmitButton>
        </form>
      ) : (
        <form onSubmit={requestLink} noValidate className="flex flex-col gap-4" aria-label="Request password reset">
          <TextField id="reset-email" label="Email 📧" type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@email.com" />
          {error && <p role="alert" className="text-sm font-semibold text-status-error">{error}</p>}
          {notice && <p role="status" className="text-sm text-emerald-700">{notice}</p>}
          {devLink && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-900">Development mode: email is not configured. <Link to={devLink} className="font-bold underline">Open reset link</Link></p>}
          <SubmitButton isLoading={busy} loadingLabel="Sending…" className="w-full py-4 text-base rounded-xl font-bold">Send reset link</SubmitButton>
        </form>
      )}
      <p className="mt-6 text-xs text-ink-400">Remembered it? <Link to="/login" className="font-bold text-signal hover:underline">Back to sign in</Link></p>
    </AuthLayout>
  );
}
