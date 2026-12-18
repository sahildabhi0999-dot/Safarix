import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout.jsx";
import { TextField, PasswordField, SubmitButton } from "../components/FormControls.jsx";
import { Shield, Route, Clock } from "../components/icons.jsx";
import {
  LOCAL_CONDUCTOR_MESSAGES,
  LOCAL_CONDUCTOR_DEMO_ENABLED,
  getCurrentLocalConductor,
  isLocalDemoConductorId,
  loginLocalConductor,
  seedDemoLocalConductors,
} from "../utils/localConductorAuth.js";

const highlights = [
  { icon: Shield, text: "Staff access — accounts are issued by GSRTC admin" },
  { icon: Route, text: "Manage your assigned trips and routes" },
  { icon: Clock, text: "Keep passengers informed of live status" },
];

// Local conductor sign-in (demo, localStorage). Separate from the intercity
// conductor login and from passenger login. There is no registration.
export default function LocalConductorLogin() {
  const navigate = useNavigate();
  const [values, setValues] = useState({ employeeId: "", password: "" });
  const [errors, setErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const isLocalDemoLogin = LOCAL_CONDUCTOR_DEMO_ENABLED && isLocalDemoConductorId(values.employeeId);

  useEffect(() => {
    if (getCurrentLocalConductor()) navigate("/local-conductor/dashboard", { replace: true });
  }, [navigate]);

  useEffect(() => {
    seedDemoLocalConductors();
  }, []);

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
  if (!isLocalDemoLogin && !values.password) next.password = "Password is required.";
    if (Object.keys(next).length) {
      setErrors(next);
      document.getElementById(next.employeeId ? "employeeId" : "password")?.focus();
      return;
    }

    setIsSubmitting(true);
    setErrors({});

    let result;
    try {
    result = await loginLocalConductor(values);
    } catch {
      result = { ok: false, field: "employeeId", message: LOCAL_CONDUCTOR_MESSAGES.generic };
    }

    if (!result.ok) {
      setErrors({ [result.field]: result.message });
      setIsSubmitting(false);
      window.setTimeout(() => document.getElementById(result.field)?.focus(), 0);
      return;
    }
    navigate("/local-conductor/dashboard");
  };

  return (
    <AuthLayout
      eyebrow="Local conductor login"
      title="Local conductor sign in"
      description="For GSRTC local bus conductors only. Use the Employee ID issued to you by the admin."
      highlights={highlights}
    >
      <div className="max-w-lg">
        <form onSubmit={handleSubmit} noValidate aria-label="Local conductor log in" className="flex flex-col gap-8">
          <fieldset disabled={isSubmitting} className="flex min-w-0 flex-col gap-5">
            <legend className="sr-only">Local conductor login details</legend>

            <TextField
              id="employeeId"
              label="Conductor ID / Employee ID 🆔"
              type="text"
              required
              autoComplete="username"
              placeholder="e.g. LOCAL-C001"
              value={values.employeeId}
              error={errors.employeeId}
              onChange={handleChange}
            />

          {isLocalDemoLogin ? (
            <p role="status" className="rounded-lg bg-sky-50 p-4 text-sm text-sky-900">
              Development-only local demo. Sign-in stays in this browser and does not contact the backend.
            </p>
          ) : (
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
          )}

            <p className="text-xs text-ink-400">Forgot your password? Ask your depot admin to reset it from the admin portal.</p>
          </fieldset>

          <SubmitButton isLoading={isSubmitting} loadingLabel="Logging in…" className="w-full">
          {isLocalDemoLogin ? "Open Local Demo 🚀" : "Conductor Login 🧑‍✈️"}
          </SubmitButton>
        </form>

        <div className="mt-10 rule-t pt-6">
          <p className="mb-3 text-sm text-ink-400">Are you a passenger?</p>
          <Link to="/login" className="btn-outline w-full">
            Passenger Login 👤
          </Link>
          <p className="mb-3 mt-6 text-sm text-ink-400">Intercity bus conductor?</p>
          <Link to="/conductor/login" className="btn-outline w-full">
            Intercity Conductor Login 🚌
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
