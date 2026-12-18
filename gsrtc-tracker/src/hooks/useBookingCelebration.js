import { useEffect, useRef, useState } from "react";
import { isSoundMuted, playBookingSuccessSound, setSoundMuted } from "../utils/bookingSound.js";

// Plays the booking-success celebration (animation flag + one sound) ONCE per
// booking reference per browser tab session. A refresh, back/forward, or a
// re-render of the same confirmation shows the finished page without replaying.
//
// Pass `undefined` while the page is still being guarded (no-op).
export default function useBookingCelebration(reference) {
  const key = reference ? `gsrtc_celebrated_${reference}` : null;

  // Decided once, on first render, before the effect marks it as played.
  const [animate] = useState(() => {
    if (!key) return false;
    try {
      return sessionStorage.getItem(key) !== "1";
    } catch {
      return true;
    }
  });
  const [muted, setMuted] = useState(isSoundMuted);
  const started = useRef(false); // survives React StrictMode's dev double-effect

  useEffect(() => {
    if (!animate || !key || started.current) return;
    started.current = true;
    try {
      sessionStorage.setItem(key, "1");
    } catch {
      /* private mode — celebration may replay on refresh, which is harmless */
    }
    playBookingSuccessSound(); // fire-and-forget; resolves false if blocked/muted
  }, [animate, key]);

  const toggleMuted = () => {
    const next = !muted;
    setMuted(next);
    setSoundMuted(next);
  };

  return { animate, muted, toggleMuted };
}
