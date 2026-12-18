import { useCallback, useEffect, useState } from "react";
import { getCurrentUser } from "../utils/authUtils.js";
import apiClient from "../utils/apiClient.js";
import { DATA_CHANGED_EVENT, announceDataChanged } from "../utils/bookingUtils.js";
import { getUserNotifications, syncReminders } from "../utils/notificationUtils.js";

const EVALUATE_EVERY_MS = 60 * 1000;
const EMPTY = { items: [], unread: 0 };

// Keeps a passenger's notifications up to date while the app is open: creates
// due reminders (deduplicated in notificationUtils), then exposes the active
// list + unread count. Re-evaluates on mount, when `refreshKey` changes
// (the navbar passes the route), every minute, and whenever bookings or
// notifications change. `userId` only exists to re-run when the session
// changes; the current session is always re-read from storage.
export default function useNotifications(userId, refreshKey) {
  const [state, setState] = useState(EMPTY);
  const [serverUnread, setServerUnread] = useState(0);

  const refresh = useCallback(() => {
    const user = getCurrentUser();
    if (!userId || !user) {
      setState(EMPTY);
      return;
    }
    // New reminders -> tell other mounted copies of this hook (navbar + page).
    if (syncReminders(user) > 0) announceDataChanged();
    const items = getUserNotifications(user);
    setState({ items, unread: items.filter((n) => !n.read).length });
    // Account updates (cancellations, refunds, SOS replies) live on the server.
    apiClient.get("/users/notifications")
      .then((response) => setServerUnread(Number(response?.unread) || 0))
      .catch(() => {});
  }, [userId]);

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, EVALUATE_EVERY_MS);
    window.addEventListener(DATA_CHANGED_EVENT, refresh);
    window.addEventListener("storage", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener(DATA_CHANGED_EVENT, refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [refresh, refreshKey]);

  return { ...state, unread: state.unread + serverUnread };
}
