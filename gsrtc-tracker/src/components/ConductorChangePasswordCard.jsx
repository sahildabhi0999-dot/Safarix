import { useState } from "react";
import { PasswordField, SubmitButton } from "./FormControls.jsx";
import { changeConductorPassword } from "../utils/conductorApi.js";

const INITIAL_VALUES = { currentPassword: "", newPassword: "", confirmPassword: "" };

/** Allows an authenticated conductor to change their database password. */
export default function ConductorChangePasswordCard() {
  const [values, setValues] = useState(INITIAL_VALUES);
  const [errors, setErrors] = useState({});
  const [statusMessage, setStatusMessage] = useState("");
  const [saving, setSaving] = useState(false);

  const handleChange = (event) => {
    const { name, value } = event.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors({});
    setStatusMessage("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (saving) return;

    const nextErrors = {};
    if (!values.currentPassword) nextErrors.currentPassword = "Enter your current password.";
    if (!values.newPassword || Array.from(values.newPassword).length < 8) {
      nextErrors.newPassword = "New password must be at least 8 characters.";
    } else if (values.newPassword === values.currentPassword) {
      nextErrors.newPassword = "New password must differ from current password.";
    }
    if (values.confirmPassword !== values.newPassword) {
      nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (Object.keys(nextErrors).length) {
      setErrors(nextErrors);
      return;
    }

    setSaving(true);
    setErrors({});
    setStatusMessage("");
    try {
      const response = await changeConductorPassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      setValues(INITIAL_VALUES);
      setStatusMessage(response?.message || "Password updated successfully.");
    } catch (err) {
      const field = err?.field && ["currentPassword", "newPassword"].includes(err.field) ? err.field : "form";
      setErrors({ [field]: err?.message || "Unable to update password." });
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} noValidate aria-label="Change conductor password" className="card flex flex-col gap-5 p-6 sm:p-8">
      <div className="flex flex-col gap-1 border-b border-paper-line pb-4">
        <h2 className="text-lg font-bold text-ink">Change Password 🔒</h2>
        <p className="text-xs text-ink-400">Update your conductor login password in the database.</p>
      </div>

      <fieldset disabled={saving} className="grid min-w-0 grid-cols-1 gap-4 md:grid-cols-3">
        <PasswordField
          id="currentPassword"
          label="Current Password"
          autoComplete="current-password"
          placeholder="Enter current password"
          value={values.currentPassword}
          error={errors.currentPassword}
          onChange={handleChange}
        />
        <PasswordField
          id="newPassword"
          label="New Password"
          autoComplete="new-password"
          placeholder="Minimum 8 characters"
          value={values.newPassword}
          error={errors.newPassword}
          onChange={handleChange}
        />
        <PasswordField
          id="confirmPassword"
          label="Confirm New Password"
          autoComplete="new-password"
          placeholder="Re-enter new password"
          value={values.confirmPassword}
          error={errors.confirmPassword}
          onChange={handleChange}
        />
      </fieldset>

      {errors.form && <p role="alert" className="text-xs font-semibold text-status-error">{errors.form}</p>}
      {statusMessage && <p role="status" className="text-xs font-semibold text-status-success">{statusMessage}</p>}

      <SubmitButton isLoading={saving} loadingLabel="Updating password…" className="w-fit px-6">
        Update Password
      </SubmitButton>
    </form>
  );
}
