const SOUND_KEY = "town-square-sound";

let context: AudioContext | null = null;

export function loadSoundEnabled(): boolean {
  return localStorage.getItem(SOUND_KEY) !== "off";
}

export function saveSoundEnabled(enabled: boolean) {
  localStorage.setItem(SOUND_KEY, enabled ? "on" : "off");
}

function audioContext(): AudioContext | null {
  const Ctor = window.AudioContext ?? window.webkitAudioContext;
  if (!Ctor) return null;
  context ??= new Ctor();
  return context;
}

export async function unlockHostAudio() {
  const ctx = audioContext();
  if (ctx?.state === "suspended") await ctx.resume();
}

function strike(
  ctx: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  peak: number,
) {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = "sine";
  osc.frequency.setValueAtTime(frequency, start);
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(peak, start + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.03);
}

export function playClocktowerChime(kind: "night" | "dawn" | "subtle" | "slayer") {
  const ctx = audioContext();
  if (!ctx) return;
  void ctx.resume();
  const t = ctx.currentTime;
  switch (kind) {
    case "subtle":
      strike(ctx, 784, t, 0.26, 0.045);
      strike(ctx, 1175, t + 0.07, 0.3, 0.03);
      return;
    case "slayer":
      strike(ctx, 660, t, 0.22, 0.075);
      strike(ctx, 440, t + 0.14, 0.32, 0.08);
      strike(ctx, 220, t + 0.28, 0.9, 0.09);
      return;
    case "night":
      strike(ctx, 392, t, 0.9, 0.07);
      strike(ctx, 523.25, t + 0.22, 1.05, 0.055);
      strike(ctx, 659.25, t + 0.46, 1.2, 0.04);
      return;
    case "dawn":
      strike(ctx, 523.25, t, 0.7, 0.065);
      strike(ctx, 659.25, t + 0.16, 0.85, 0.055);
      strike(ctx, 783.99, t + 0.34, 1.05, 0.045);
      return;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export function speakHostLine(text: string) {
  if (!window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.rate = 0.94;
  utterance.pitch = 0.92;
  utterance.volume = 0.9;
  window.speechSynthesis.speak(utterance);
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
