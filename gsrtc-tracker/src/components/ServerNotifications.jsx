import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import apiClient from "../utils/apiClient.js";
import { announceDataChanged } from "../utils/bookingUtils.js";

// Account updates stored on the server (cancellations, refunds, SOS responses).
export default function ServerNotifications() {
  const navigate = useNavigate();
  const [items, setItems] = useState([]);
  const [error, setError] = useState("");

  const load = useCallback(() => apiClient.get("/users/notifications")
    .then((response) => { setItems(Array.isArray(response?.data) ? response.data : []); setError(""); })
    .catch((err) => setError(err.message || "Unable to load account updates.")), []);
  useEffect(() => { load(); }, [load]);

  const open = async (item) => {
    if (!item.isRead) await apiClient.request(`/users/notifications/${item.id}/read`, { method: "PATCH", body: {} }).catch(() => null);
    announceDataChanged();
    if (item.actionUrl) navigate(item.actionUrl); else load();
  };
  const readAll = async () => { await apiClient.post("/users/notifications/read-all", {}).catch(() => null); announceDataChanged(); load(); };

  if (error) return <p role="alert" className="text-sm text-status-error">{error}</p>;
  if (items.length === 0) return null;
  const unread = items.filter((item) => !item.isRead).length;
  return (
    <section aria-label="Account updates" className="flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <h2 className="text-lg font-bold text-ink">Account updates 📬 <span className="font-mono text-sm text-ink-400">({unread} unread)</span></h2>
        {unread > 0 && <button type="button" onClick={readAll} className="btn-outline rounded-xl px-4 py-2 text-xs font-bold">Mark all read</button>}
      </div>
      <ul className="flex flex-col gap-3">
        {items.map((item) => (
          <li key={item.id} className={`card p-4 ${item.isRead ? "" : "border-ink"}`}>
            <p className={`text-sm text-ink ${item.isRead ? "font-medium" : "font-semibold"}`}>{item.title}</p>
            <p className="mt-1 text-sm text-ink-400">{item.message}</p>
            <div className="mt-2 flex items-center justify-between text-xs text-ink-400">
              <span>{new Date(item.createdAt).toLocaleString("en-IN")}</span>
              <button type="button" onClick={() => open(item)} className="font-bold text-signal hover:underline">{item.actionUrl ? "View" : item.isRead ? "" : "Mark read"}</button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
