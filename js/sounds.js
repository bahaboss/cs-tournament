/**
 * Sound effects using Web Audio API — synthesized, no external files.
 * Toggleable via settings.sound.
 */

import { getState, update } from "./storage.js";

let ctx = null;
function ensureCtx() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); }
    catch { ctx = null; }
  }
  if (ctx && ctx.state === "suspended") ctx.resume().catch(() => {});
  return ctx;
}

function tone(freq, duration = 0.08, type = "square", gain = 0.05) {
  if (!getState().settings.sound) return;
  const c = ensureCtx();
  if (!c) return;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, c.currentTime);
  g.gain.setValueAtTime(0, c.currentTime);
  g.gain.linearRampToValueAtTime(gain, c.currentTime + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + duration);
  o.connect(g).connect(c.destination);
  o.start();
  o.stop(c.currentTime + duration);
}

export const sfx = {
  click: () => tone(820, 0.04, "square", 0.03),
  hover: () => tone(620, 0.03, "sine", 0.02),
  success: () => { tone(660, 0.06, "square", 0.04); setTimeout(() => tone(990, 0.1, "square", 0.04), 70); },
  ok: () => tone(990, 0.06, "triangle", 0.04),
  warn: () => tone(220, 0.12, "sawtooth", 0.04),
  error: () => { tone(180, 0.08, "sawtooth", 0.05); setTimeout(() => tone(140, 0.12, "sawtooth", 0.05), 80); },
  draft: () => { tone(440, 0.05, "square", 0.04); setTimeout(() => tone(660, 0.06, "square", 0.04), 60); setTimeout(() => tone(880, 0.08, "square", 0.04), 140); },
  bracket: () => { for (let i = 0; i < 4; i++) setTimeout(() => tone(440 + i * 110, 0.05, "triangle", 0.035), i * 60); },
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 0.12, "square", 0.05), i * 90));
  },
  pickban: () => tone(740, 0.06, "square", 0.04),
};

export function toggleSound() {
  update((s) => { s.settings.sound = !s.settings.sound; });
}

export function isSoundOn() {
  return !!getState().settings.sound;
}
