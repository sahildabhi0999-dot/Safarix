import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import PageHero from "../components/PageHero.jsx";
import { TextField, SubmitButton } from "../components/FormControls.jsx";
import { getCurrentUser } from "../utils/authUtils.js";
import apiClient from "../utils/apiClient.js";

const initial = { organization: "", contactPerson: "", phone: "", email: "", passengerCount: "", travelDate: "", requestedBuses: "1" };

// Passengers (colleges, offices, tour groups) ask the depot for bus allocation; admins approve or reject.
export default function GroupBooking() {
  const [values, setValues] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  if (!getCurrentUser()) return <Navigate to="/login" replace />;

  const set = (event) => setValues((prev) => ({ ...prev, [event.target.name]: event.target.value }));
  const submit = async (event) => {
    event.preventDefault();
    setError(""); setBusy(true);
    try {
      await apiClient.post("/users/group-requests", { ...values, passengerCount: Number(values.passengerCount), requestedBuses: Number(values.requestedBuses) });
      setSent(true);
    } catch (err) { setError(err.message || "Unable to submit your request."); }
    finally { setBusy(false); }
  };

  const today = new Date().toISOString().slice(0, 10);
  return (
    <>
      <PageHero compact eyebrow="Group travel 👥" title="Request a group booking" description="Travelling with 10 or more people? Tell us your plan and the depot will review it." />
      <section className="container-page pb-12">
        <div className="card mx-auto max-w-2xl p-6 sm:p-8">
          {sent ? (
            <div role="status">
              <p className="text-lg font-semibold text-ink">Request submitted ✅</p>
              <p className="mt-1 text-sm text-ink-400">The depot will review your request and contact you on the details you provided.</p>
              <Link to="/profile" className="btn-primary mt-4 inline-flex">Back to profile</Link>
            </div>
          ) : (
            <form onSubmit={submit} noValidate className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Group booking request">
              <TextField id="organization" label="Organization / group name" value={values.organization} onChange={set} className="sm:col-span-2" />
              <TextField id="contactPerson" label="Contact person" value={values.contactPerson} onChange={set} />
              <TextField id="phone" label="Phone" type="tel" value={values.phone} onChange={set} />
              <TextField id="email" label="Email" type="email" value={values.email} onChange={set} className="sm:col-span-2" />
              <TextField id="passengerCount" label="Passengers (10 or more)" type="number" min="10" max="1000" value={values.passengerCount} onChange={set} />
              <TextField id="requestedBuses" label="Buses needed" type="number" min="1" max="50" value={values.requestedBuses} onChange={set} />
              <TextField id="travelDate" label="Travel date" type="date" min={today} value={values.travelDate} onChange={set} className="sm:col-span-2" />
              {error && <p role="alert" className="text-sm font-semibold text-status-error sm:col-span-2">{error}</p>}
              <div className="sm:col-span-2">
                <SubmitButton isLoading={busy} loadingLabel="Submitting…" className="w-full sm:w-auto">Submit request 🚌</SubmitButton>
              </div>
            </form>
          )}
        </div>
      </section>
    </>
  );
}
