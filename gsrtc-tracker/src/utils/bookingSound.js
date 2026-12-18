// Booking-success sound, synthesised with the Web Audio API — no audio file,
// no network, nothing to download. UI feedback only; it never affects booking.
//
// Shape (~1.5 s): a rising C5 → G5 two-note "ticket chime", then a soft low
// stamp thump landing together with a bright C6 as the CONFIRMED stamp hits.
//
// Browsers can block audio that did not follow a user gesture. Every failure
// path resolves to `false` silently — the animation never depends on sound.

const MUTE_KEY = "gsrtc_sound_muted";

export const isSoundMuted = () => {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
};

export const setSoundMuted = (muted) => {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    /* storage unavailable — preference just isn't remembered */
  }
};

// [frequency Hz, start s, length s, peak gain]
export const CHIME_NOTES = [
  [523.25, 0, 0.55, 0.5],
  [783.99, 0.32, 0.6, 0.5],
  [1046.5, 1.0, 0.5, 0.55],
];
const THUMP_AT = 1.0;
const MASTER_GAIN = 0.22;
export const SOUND_LENGTH_S = 1.5;

function scheduleChime(ctx, master, [freq, start, length, peak]) {
  const t = ctx.currentTime + start;
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, t);
  env.gain.exponentialRampToValueAtTime(peak, t + 0.015);
  env.gain.exponentialRampToValueAtTime(0.0001, t + length);
  env.connect(master);

  // Sine fundamental + a quiet octave-up triangle for a soft bell tone.
  [["sine", freq, 1], ["triangle", freq * 2, 0.18]].forEach(([type, f, level]) => {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.value = f;
    g.gain.value = level;
    osc.connect(g);
    g.connect(env);
    osc.start(t);
    osc.stop(t + length + 0.05);
  });
}

function scheduleThump(ctx, master) {
  const t = ctx.currentTime + THUMP_AT;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(150, t);
  osc.frequency.exponentialRampToValueAtTime(55, t + 0.14);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(0.7, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.18);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + 0.2);
}

// Resolves true if sound was started, false if skipped/blocked. Never rejects.
export async function playBookingSuccessSound() {
  try {
    if (isSoundMuted()) return false;
    const nav = globalThis.navigator;
    // If the browser says the user has never interacted with the page, autoplay is blocked.
    if (nav?.userActivation && !nav.userActivation.hasBeenActive) return false;

    const Ctx = globalThis.AudioContext || globalThis.webkitAudioContext;
    if (!Ctx) return false;

    const ctx = new Ctx();
    if (ctx.state === "suspended") await ctx.resume();
    // Still suspended = blocked. Drop it now so it can't start later at a random moment.
    if (ctx.state !== "running") {
      ctx.close?.().catch?.(() => {});
      return false;
    }

    const master = ctx.createGain();
    master.gain.value = MASTER_GAIN;
    master.connect(ctx.destination);
    CHIME_NOTES.forEach((note) => scheduleChime(ctx, master, note));
    scheduleThump(ctx, master);

    setTimeout(() => ctx.close?.().catch?.(() => {}), (SOUND_LENGTH_S + 0.4) * 1000);
    return true;
  } catch {
    return false;
  }
}
