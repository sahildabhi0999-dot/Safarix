import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import AuthLayout from "../components/AuthLayout.jsx";
import { TextField, PasswordField, SelectField, SubmitButton } from "../components/FormControls.jsx";
import {
  AUTH_MESSAGES,
  GENDER_OPTIONS,
  getPasswordStrength,
  registerUser,
  todayISO,
  validateRegistration,
} from "../utils/authUtils.js";

const INITIAL_VALUES = {
  fullName: "",
  mobile: "",
  email: "",
  password: "",
  confirmPassword: "",
  dob: "",
  gender: "",
};

// Order the fields appear in — used to focus the first invalid one on submit.
const FIELD_ORDER = ["fullName", "mobile", "email", "password", "confirmPassword", "dob", "gender"];

const STRENGTH_STYLES = {
  1: { bar: "bg-status-error", text: "text-status-error" },
  2: { bar: "bg-signal", text: "text-signal-ink" },
  3: { bar: "bg-signal", text: "text-signal-ink" },
  4: { bar: "bg-status-success", text: "text-status-success" },
};

function PasswordStrength({ password }) {
  const { score, label } = getPasswordStrength(password);
  if (!score) return null;
  const styles = STRENGTH_STYLES[score];

  return (
    <div className="flex items-center gap-3">
      <div aria-hidden="true" className="grid flex-1 grid-cols-4 gap-1">
        {[1, 2, 3, 4].map((segment) => (
          <span key={segment} className={`h-[3px] ${segment <= score ? styles.bar : "bg-paper-line"}`} />
        ))}
      </div>
      <p aria-live="polite" className={`font-mono text-xs uppercase tracking-wide ${styles.text}`}>
        <span className="sr-only">Password strength: </span>
        {label}
      </p>
    </div>
  );
}

export default function Register() {
  const navigate = useNavigate();
  // Booking-in-progress target handed over by Login (see Login.jsx); passed
  // back so the passenger still lands on their booking after registering + logging in.
  const redirectTo = useLocation().state?.redirectTo;
  const [values, setValues] = useState(INITIAL_VALUES);
  const [touched, setTouched] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  // Errors that only exist after submitting (duplicate email / mobile). Cleared
  // per field as soon as the user edits that field.
  const [submitErrors, setSubmitErrors] = useState({});

  const errors = validateRegistration(values);
  const visibleErrors = {
    ...Object.fromEntries(Object.entries(errors).filter(([field]) => touched[field])),
    ...submitErrors,
  };

  const handleChange = (e) => {
    const { name } = e.target;
    // Mobile accepts digits only, capped at 10 — blocks stray spaces/+91 as you type.
    const value = name === "mobile" ? e.target.value.replace(/\D/g, "").slice(0, 10) : e.target.value;
    setValues((prev) => ({ ...prev, [name]: value }));
    setSubmitErrors((prev) => {
      if (!prev[name] && !prev.form) return prev;
      const next = { ...prev };
      delete next[name];
      delete next.form;
      return next;
    });
  };

  const handleBlur = (e) => {
    const { name } = e.target;
    setTouched((prev) => ({ ...prev, [name]: true }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;

    setTouched(Object.fromEntries(FIELD_ORDER.map((field) => [field, true])));

    const firstInvalid = FIELD_ORDER.find((field) => errors[field]);
    if (firstInvalid) {
      document.getElementById(firstInvalid)?.focus();
      return;
    }

    setIsSubmitting(true);
    setSubmitErrors({});

    let result;
    try {
      result = await registerUser(values);
    } catch {
      result = { ok: false, errors: { email: AUTH_MESSAGES.generic } };
    }

    if (!result.ok) {
      setSubmitErrors(result.errors);
      setIsSubmitting(false);
      // Wait a tick so the re-enabled fieldset can actually take focus.
      const field = FIELD_ORDER.find((name) => result.errors[name]);
      window.setTimeout(() => document.getElementById(field)?.focus(), 0);
      return;
    }

    // The login page shows a one-time confirmation notice.
    navigate("/login", { state: { registered: true, ...(redirectTo ? { redirectTo } : {}) } });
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
      eyebrow="Your next journey starts here"
      title="Welcome to Safarix!"
      description="Create your Safarix account and keep every journey a little smoother. ✨"
      formTitle="Create your account ✨"
      formDescription="A few details, and you’re ready to ride"
      formIcon="user"
      maxWidthClassName="max-w-2xl"
    >
      <form onSubmit={handleSubmit} noValidate aria-label="Create account" className="flex flex-col gap-8">
        <fieldset disabled={isSubmitting} className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2">
          <legend className="sr-only">Account details</legend>

          <TextField
            {...fieldProps("fullName")}
            label="Full name 👤"
            type="text"
            required
            autoComplete="name"
            placeholder="Aryan Gevariya"
            className="sm:col-span-2"
          />

          <TextField
            {...fieldProps("mobile")}
            label="Mobile number 📞"
            type="tel"
            inputMode="numeric"
            maxLength={10}
            required
            autoComplete="tel-national"
            placeholder="9876543210"
            prefix="+91"
          />

          <TextField
            {...fieldProps("email")}
            label="Email address 📧"
            type="email"
            required
            autoComplete="email"
            placeholder="aryan@email.com"
          />

          <PasswordField
            {...fieldProps("password")}
            label="Password 🔒"
            required
            autoComplete="new-password"
            placeholder="At least 8 characters"
            hint="Minimum 8 characters."
            footer={<PasswordStrength password={values.password} />}
          />

          <PasswordField
            {...fieldProps("confirmPassword")}
            label="Confirm password 🔒"
            required
            autoComplete="new-password"
            placeholder="Re-enter your password"
          />

          <TextField
            {...fieldProps("dob")}
            label="Date of birth 🎂"
            optional
            type="date"
            min="1900-01-01"
            max={todayISO()}
            autoComplete="bday"
          />

          <SelectField {...fieldProps("gender")} label="Gender 👥" optional autoComplete="sex">
            <option value="">Select gender</option>
            {GENDER_OPTIONS.map((option) => (
              <option key={option} value={option}>
                {option}
              </option>
            ))}
          </SelectField>
        </fieldset>

        {submitErrors.form && (
          <p role="alert" className="text-sm text-status-error">
            {submitErrors.form}
          </p>
        )}

        <SubmitButton isLoading={isSubmitting} loadingLabel="Creating account…" className="w-full sm:w-auto sm:self-start">
          Register ✨
        </SubmitButton>
      </form>

      <p className="mt-10 rule-t pt-6 text-sm text-ink-400">
        Already have an account?{" "}
        <Link
          to="/login"
          state={redirectTo ? { redirectTo } : undefined}
          className="font-semibold text-ink underline underline-offset-4"
        >
          Login
        </Link>
      </p>
    </AuthLayout>
  );
}
