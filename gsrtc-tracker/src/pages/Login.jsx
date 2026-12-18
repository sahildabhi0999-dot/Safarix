import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout.jsx";
import { TextField, PasswordField, SubmitButton } from "../components/FormControls.jsx";
import { Check } from "../components/icons.jsx";
import { AUTH_MESSAGES, loginUser, validateLogin } from "../utils/authUtils.js";

const FIELD_ORDER = ["identifier", "password"];

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();

  const [values, setValues] = useState({ identifier: "", password: "" });
  const [remember, setRemember] = useState(false);
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitErrors, setSubmitErrors] = useState({});

  const [justRegistered] = useState(() => Boolean(location.state?.registered));
  const [redirectTo] = useState(() => {
    const target = location.state?.redirectTo;
    return typeof target?.pathname === "string" && target.pathname.startsWith("/") ? target : null;
  });

  useEffect(() => {
    if (location.state?.registered) {
      navigate(location.pathname, { replace: true, state: redirectTo ? { redirectTo } : null });
    }
  }, [location.pathname, location.state, navigate, redirectTo]);

  const errors = validateLogin(values);
  const visibleErrors = {
    ...Object.fromEntries(Object.entries(errors).filter(([field]) => touched[field])),
    ...submitErrors,
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setValues((prev) => ({ ...prev, [name]: value }));
    setSubmitErrors((prev) => (Object.keys(prev).length ? {} : prev));
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setTouched({ identifier: true, password: true });

    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setIsSubmitting(true);
    setSubmitErrors({});

    let result;
    try {
      result = await loginUser(values);
    } catch {
      result = { ok: false, field: "identifier", message: AUTH_MESSAGES.generic };
    }

    if (!result.ok) {
      setSubmitErrors({ [result.field]: result.message });
      setIsSubmitting(false);
      window.setTimeout(() => document.getElementById(result.field)?.focus(), 0);
      return;
    }

    if (redirectTo) {
      navigate(redirectTo.pathname, { replace: true, state: redirectTo.state });
    } else {
      navigate("/");
    }
  };

  const fieldProps = (name) => ({
    id: name,
    value: values[name],
    error: visibleErrors[name],
    onChange: handleChange,
    onBlur: handleBlur,
  });

  return (
    <AuthLayout
      variant="passenger"
      matchPanels
      formLogoOnly
      eyebrow="Smart & reliable travel"
      title="Welcome Back! 👋"
      description="Log in to book tickets, track your bus, and enjoy a smoother journey. 🚌"
    >
      <div className="w-full">
        {justRegistered && (
          <div role="status" className="mb-6 flex items-start gap-3 rounded-2xl bg-emerald-50 border border-emerald-200 p-4">
            <Check className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 stroke-[3]" />
            <div>
              <p className="text-sm font-bold text-emerald-900">Account created successfully!</p>
              <p className="mt-0.5 text-xs text-emerald-700">Log in with your email or mobile number to continue.</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate aria-label="Log in" className="flex flex-col gap-6">
          <fieldset disabled={isSubmitting} className="flex min-w-0 flex-col gap-4">
            <legend className="sr-only">Login details</legend>

            <TextField
              {...fieldProps("identifier")}
              label="Email or mobile number 📧"
              type="text"
              required
              autoComplete="username"
              placeholder="e.g. aryan@email.com or 9876543210"
            />

            <PasswordField
              {...fieldProps("password")}
              label="Password 🔒"
              required
              autoComplete="current-password"
              placeholder="Enter your password"
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <label className="flex items-center gap-2.5 text-xs font-semibold text-ink-600 cursor-pointer select-none">
                <input
                  type="checkbox"
                  name="remember"
                  checked={remember}
                  onChange={(e) => setRemember(e.target.checked)}
                  className="h-4 w-4 rounded border-paper-line text-signal focus:ring-signal"
                />
                Remember me
              </label>

              <Link
                to="/forgot-password"
                className="text-xs font-bold text-signal hover:underline"
              >
                Forgot password?
              </Link>
            </div>
          </fieldset>

          <SubmitButton isLoading={isSubmitting} loadingLabel="Signing in…" className="w-full py-4 text-base rounded-xl font-bold shadow-md">
            Sign In ✨
          </SubmitButton>
        </form>

        <div className="mt-8 pt-6 border-t border-paper-line text-center text-xs text-ink-600">
          Don't have an account?{" "}
          <Link
            to="/register"
            state={redirectTo ? { redirectTo } : undefined}
            className="font-bold text-signal hover:underline"
          >
            Create an account ✨
          </Link>
        </div>

        <div className="mt-6 pt-6 border-t border-paper-line">
          <p className="text-center text-xs font-semibold text-ink-400 mb-3">Operating as staff or conductor?</p>
          <Link to="/conductor/login" className="btn-outline w-full rounded-xl text-center py-2.5 text-xs font-bold">
            Conductor Portal 🚌
          </Link>
        </div>
      </div>
    </AuthLayout>
  );
}
