import { useEffect, useState } from "react";
import { TextField, SubmitButton } from "./FormControls.jsx";
import {
  addEmergencyContact,
  deleteEmergencyContact,
  getEmergencyContacts,
  updateEmergencyContact,
} from "../utils/authUtils.js";
import { MOBILE_PATTERN } from "../utils/passengerUtils.js";

const EMPTY_FORM = { contactName: "", relationship: "", phone: "" };

function validateContact(values) {
  const errors = {};
  if (!values.contactName.trim()) errors.contactName = "Contact name is required.";
  else if (values.contactName.trim().length < 2) errors.contactName = "Enter at least 2 characters.";
  if (!values.phone.trim()) errors.phone = "Mobile number is required.";
  else if (!MOBILE_PATTERN.test(values.phone.trim())) errors.phone = "Enter a valid 10-digit mobile number.";
  return errors;
}

export default function EmergencyContactsPanel() {
  const [contacts, setContacts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [editingId, setEditingId] = useState(null);
  const [values, setValues] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [pageError, setPageError] = useState("");

  useEffect(() => {
    let active = true;
    getEmergencyContacts()
      .then((rows) => { if (active) setContacts(rows); })
      .catch((error) => { if (active) setPageError(error.message || "Unable to load emergency contacts."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setValues(EMPTY_FORM);
    setErrors({});
    setPageError("");
  };

  const handleChange = (event) => {
    const { name } = event.target;
    const value = name === "phone" ? event.target.value.replace(/\D/g, "").slice(0, 10) : event.target.value;
    setValues((previous) => ({ ...previous, [name]: value }));
    setErrors((previous) => ({ ...previous, [name]: undefined, form: undefined }));
    setPageError("");
  };

  const handleEdit = (contact) => {
    setEditingId(contact._id);
    setValues({ contactName: contact.contactName || "", relationship: contact.relationship || "", phone: contact.phone || "" });
    setErrors({});
    setPageError("");
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const nextErrors = validateContact(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length) {
      document.getElementById(Object.keys(nextErrors)[0])?.focus();
      return;
    }

    setSaving(true);
    setPageError("");
    try {
      const response = editingId
        ? await updateEmergencyContact(editingId, values)
        : await addEmergencyContact(values);
      if (!response?.success || !response?.data) throw new Error(response?.message || "Unable to save emergency contact.");
      setContacts((previous) => editingId
        ? previous.map((contact) => contact._id === editingId ? response.data : contact)
        : [response.data, ...previous]);
      resetForm();
    } catch (error) {
      if (error.field) setErrors((previous) => ({ ...previous, [error.field]: error.message }));
      else setPageError(error.message || "Unable to save emergency contact.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id) => {
    setDeletingId(id);
    setPageError("");
    try {
      await deleteEmergencyContact(id);
      setContacts((previous) => previous.filter((contact) => contact._id !== id));
      if (editingId === id) resetForm();
    } catch (error) {
      setPageError(error.message || "Unable to delete emergency contact.");
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <section aria-labelledby="emergency-contacts-title" className="card flex flex-col gap-7 p-6 sm:p-10">
      <div className="flex flex-col gap-2 rule-b pb-5">
        <h2 id="emergency-contacts-title" className="text-2xl font-bold tracking-tight text-ink">Emergency contacts 🛡️</h2>
        <p className="text-sm text-ink-400">Keep trusted contacts available for your journeys.</p>
      </div>

      <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-5">
        <h3 className="text-sm font-semibold uppercase tracking-[0.1em] text-ink">
          {editingId ? "✏️ Edit contact" : "➕ Add a contact"}
        </h3>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
          <TextField id="contactName" label="Contact name 👤" value={values.contactName} onChange={handleChange} error={errors.contactName} required autoComplete="name" />
          <TextField id="relationship" label="Relationship 🤝" value={values.relationship} onChange={handleChange} error={errors.relationship} optional />
          <TextField id="phone" label="Mobile number 📞" type="tel" inputMode="numeric" maxLength={10} value={values.phone} onChange={handleChange} error={errors.phone} required autoComplete="tel-national" prefix="+91" />
        </div>
        {errors.form && <p role="alert" className="text-sm text-status-error">{errors.form}</p>}
        <div className="flex flex-wrap gap-3">
          <SubmitButton isLoading={saving} loadingLabel="Saving contact…" className="w-full sm:w-auto">
            {editingId ? "💾 Save contact" : "➕ Add contact"}
          </SubmitButton>
          {editingId && <button type="button" onClick={resetForm} disabled={saving} className="btn-outline">Cancel ✕</button>}
        </div>
      </form>

      {pageError && <p role="alert" className="text-sm text-status-error">{pageError}</p>}
      <div aria-live="polite">
        {loading ? (
          <p role="status" className="rule-t py-5 text-sm text-ink-400">Loading emergency contacts…</p>
        ) : contacts.length === 0 ? (
          <p className="rule-t py-5 text-sm text-ink-400">No emergency contacts added yet.</p>
        ) : (
          <ul className="rule-t">
            {contacts.map((contact) => (
              <li key={contact._id} className="flex flex-wrap items-center justify-between gap-4 rule-b py-5">
                <div className="flex min-w-0 flex-col gap-1">
                  <span className="font-semibold text-ink">{contact.contactName}</span>
                  <span className="text-sm text-ink-400">
                    {contact.relationship ? `${contact.relationship} · ` : ""}+91 {contact.phone}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => handleEdit(contact)} className="btn-outline px-4 py-2.5 text-xs">Edit</button>
                  <button type="button" onClick={() => handleDelete(contact._id)} disabled={deletingId === contact._id} className="btn-danger px-4 py-2.5 text-xs disabled:opacity-60">
                    {deletingId === contact._id ? "Removing…" : "Delete"}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
