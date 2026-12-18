import { useState } from "react";
import { Eye, EyeOff } from "./icons.jsx";

// Same field styling as ContactForm / PassengerFormCard (flat, hairline border,
// ink border on focus, status-error on error) — shared here so Login and
// Register stay identical to each other without duplicating the class strings.
export const inputClass =
  "w-full rounded-xl border border-paper-line bg-white px-4 py-3.5 text-sm font-semibold text-ink placeholder:text-ink-400/70 transition-all duration-200 hover:border-ink-400 focus:border-navy focus:ring-2 focus:ring-navy/15 focus:outline-none disabled:cursor-not-allowed disabled:opacity-60";
const errorClass = "border-status-error bg-red-50/20 focus:border-status-error focus:ring-status-error/20";

function describedBy(id, error, hint) {
  if (error) return `${id}-error`;
  if (hint) return `${id}-hint`;
  return undefined;
}

function FieldShell({ id, label, optional, error, hint, footer, className = "", children }) {
  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <label htmlFor={id} className="flex items-baseline justify-between text-sm font-medium text-ink">
        {label}
        {optional && <span className="text-xs font-normal text-ink-400">Optional</span>}
      </label>
      {children}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-status-error">
          {error}
        </p>
      ) : (
        hint && (
          <p id={`${id}-hint`} className="text-xs text-ink-400">
            {hint}
          </p>
        )
      )}
      {footer}
    </div>
  );
}

// Every field uses id === name, so form handlers can key off e.target.name and
// pages can focus the first invalid field with document.getElementById(name).
export function TextField({ id, label, optional, error, hint, prefix, className, ...inputProps }) {
  const input = (
    <input
      id={id}
      name={id}
      aria-invalid={Boolean(error)}
      aria-describedby={describedBy(id, error, hint)}
      className={`${inputClass} ${error ? errorClass : ""} ${prefix ? "min-w-0" : ""}`}
      {...inputProps}
    />
  );

  return (
    <FieldShell id={id} label={label} optional={optional} error={error} hint={hint} className={className}>
      {prefix ? (
        <div className="flex">
          <span
            aria-hidden="true"
            className={`flex items-center border border-r-0 bg-paper-dim px-3.5 font-mono text-sm text-ink-600 ${
              error ? "border-status-error" : "border-paper-line"
            }`}
          >
            {prefix}
          </span>
          {input}
        </div>
      ) : (
        input
      )}
    </FieldShell>
  );
}

export function PasswordField({ id, label, error, hint, footer, className, ...inputProps }) {
  const [visible, setVisible] = useState(false);

  return (
    <FieldShell id={id} label={label} error={error} hint={hint} footer={footer} className={className}>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visible ? "text" : "password"}
          aria-invalid={Boolean(error)}
          aria-describedby={describedBy(id, error, hint)}
          className={`${inputClass} pr-12 [&::-ms-reveal]:hidden ${error ? errorClass : ""}`}
          {...inputProps}
        />
        <button
          type="button"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={`${visible ? "Hide" : "Show"} ${label.toLowerCase()}`}
          aria-pressed={visible}
          aria-controls={id}
          className="absolute inset-y-0 right-0 flex w-12 items-center justify-center text-ink-400 transition-colors duration-200 hover:text-ink"
        >
          {visible ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
        </button>
      </div>
    </FieldShell>
  );
}

export function SelectField({ id, label, optional, error, hint, className, children, ...selectProps }) {
  return (
    <FieldShell id={id} label={label} optional={optional} error={error} hint={hint} className={className}>
      <select
        id={id}
        name={id}
        aria-invalid={Boolean(error)}
        aria-describedby={describedBy(id, error, hint)}
        className={`${inputClass} ${error ? errorClass : ""}`}
        {...selectProps}
      >
        {children}
      </select>
    </FieldShell>
  );
}

// Primary submit button with the site's existing indeterminate loadbar
// (same one used by Search / Payment) underneath while loading.
export function SubmitButton({ isLoading, loadingLabel, className = "", children }) {
  return (
    <div className="flex flex-col gap-3">
      <button
        type="submit"
        disabled={isLoading}
        aria-busy={isLoading}
        className={`btn-primary disabled:cursor-not-allowed disabled:opacity-60 ${className}`}
      >
        {isLoading ? loadingLabel : children}
      </button>
      <div aria-hidden="true" className={`h-[2px] w-full overflow-hidden ${isLoading ? "bg-paper-line" : ""}`}>
        {isLoading && <div className="h-full w-1/3 animate-loadbar bg-signal" />}
      </div>
      <p role="status" className="sr-only">
        {isLoading ? loadingLabel : ""}
      </p>
    </div>
  );
}
