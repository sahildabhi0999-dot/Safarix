import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout.jsx";
import { TextField, PasswordField, SubmitButton } from "../components/FormControls.jsx";
import { Shield, Route, Clock } from "../components/icons.jsx";
import {
  CONDUCTOR_MESSAGES,
  getCurrentConductor,
  loginConductor,
} from "../utils/conductorAuth.js";
import { getCurrentLocalConductor } from "../utils/localConductorAuth.js";

const highlights = [
  { icon: Shield, text: "🔐 Staff access — accounts are issued by GSRTC admin" },
  { icon: Route, text: "🗺️ Manage your assigned trips and routes" },
  { icon: Clock, text: "📍 Keep passengers informed of live bus status" },
];

// Ordinary conductor sign-in uses the backend API. The local-only demo flow is
// available on its separate route and only in the Vite development server.
export default function ConductorLogin() {
  const navigate = useNavigate();
  const [values, setValues] = useState({ employeeId: "", password: "" });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Already logged in as a conductor → go straight to the dashboard.
  useEffect(() => {
    if (getCurrentConductor()) navigate("/conductor/dashboard", { replace: true });
    else if (getCurrentLocalConductor()) navigate("/local-conductor/dashboard", { replace: true });
  }, [navigate]);

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => (Object.keys(prev).length ? {} : prev));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    const next = {};
    if (!values.employeeId.trim()) next.employeeId = "Enter your Conductor ID / Employee ID.";
    if (!values.password) next.password = "Password is required.";
    if (Object.keys(next).length) {
      setErrors(next);
      document.getElementById(next.employeeId ? "employeeId" : "password")?.focus();
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    let result;
    let destination = "/conductor/dashboard";
    try {
      result = await loginConductor(values);
      if (result.ok && result.conductor?.conductorType === "LOCAL") destination = "/local-conductor/dashboard";
    } catch {
      result = { ok: false, field: "employeeId", message: CONDUCTOR_MESSAGES.generic };
    }

    if (!result.ok) {
      setErrors({ [result.field]: result.message });
      setIsSubmitting(false);
      window.setTimeout(() => document.getElementById(result.field)?.focus(), 0);
      return;
    }

    navigate(destination);
  };

  return (
    <AuthLayout
      showTopBrand
      matchPanels
      formLogoOnly
      eyebrow="Conductor login"
      title="Welcome! 🧑‍✈️"
      description="For GSRTC conductors only. Sign in with your issued Employee ID to manage routes and keep passengers updated. 🚌"
      highlights={highlights}
    >
      <div className="max-w-lg">
        <form onSubmit={handleSubmit} noValidate aria-label="Conductor log in" className="flex flex-col gap-8">
          <fieldset disabled={isSubmitting} className="flex min-w-0 flex-col gap-5">
            <legend className="sr-only">Conductor login details</legend>

            <TextField
              id="employeeId"
              label="Conductor ID / Employee ID 🆔"
              type="text"
              required
              autoComplete="username"
              placeholder="e.g. GSRTC1001"
              value={values.employeeId}
              error={errors.employeeId}
              onChange={handleChange}
            />

            <PasswordField
              id="password"
              label="Password 🔒"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
              value={values.password}
              error={errors.password}
              onChange={handleChange}
            />

            <p className="text-xs text-ink-400">Forgot your password? Ask your depot admin to reset it from the admin portal.</p>
          </fieldset>

          <SubmitButton isLoading={isSubmitting} loadingLabel="Logging in…" className="w-full">
            Conductor Login 🧑‍✈️
          </SubmitButton>
        </form>

        <div className="mt-10 rule-t pt-6">
          <p className="mb-3 text-sm text-ink-400">Are you a passenger?</p>
          <Link to="/login" className="btn-outline w-full">
            Passenger Login 👤
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
