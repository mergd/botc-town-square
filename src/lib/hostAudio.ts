const SOUND_KEY = "town-square-sound";

let context: AudioContext | null = null;
let cachedVoice: SpeechSynthesisVoice | null = null;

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

// Prefer neural/enhanced/natural English storytelling voices over robotic default voices.
const VOICE_PREFERENCES: [RegExp, number][] = [
  [/natural|neural|online/i, 120],
  [/enhanced|premium|siri/i, 100],
  [/\b(aria|jenny|guy|ryan|sonia|libby|ava|andrew|emma|brian)\b/i, 95],
  [/\b(daniel|serena|arthur|martha|samantha|karen|moira|tessa|oliver|kate)\b/i, 85],
  [/google uk english|google us english/i, 75],
  [/en-GB/i, 20],
  [/en-US|en-AU|en-IE/i, 12],
  [/espeak|compact|whisper|zarvox|trinoids|albert|bad news|bells|boing|bubbles|cellos|fred|junior|ralph/i, -200],
];

function scoreVoice(voice: SpeechSynthesisVoice): number {
  if (!/^en\b/i.test(voice.lang)) return -1000;
  let score = 0;
  const label = `${voice.name} ${voice.voiceURI} ${voice.lang}`;
  for (const [pattern, weight] of VOICE_PREFERENCES) {
    if (pattern.test(label)) score += weight;
  }
  if (!voice.localService) score += 10; // cloud/neural voices are usually higher quality
  return score;
}

function pickBestVoice(): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices();
  if (voices.length === 0) return cachedVoice;
  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -Infinity;
  for (const voice of voices) {
    const score = scoreVoice(voice);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }
  cachedVoice = best;
  return best;
}

if (typeof window !== "undefined" && window.speechSynthesis) {
  window.speechSynthesis.addEventListener?.("voiceschanged", () => {
    cachedVoice = null;
    pickBestVoice();
  });
}

export async function unlockHostAudio() {
  pickBestVoice();
  const ctx = audioContext();
  if (ctx?.state === "suspended") await ctx.resume();
}

function bellStrike(
  ctx: AudioContext,
  frequency: number,
  start: number,
  duration: number,
  peak: number,
) {
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(frequency * 4.5, start);
  filter.frequency.exponentialRampToValueAtTime(Math.max(240, frequency * 1.4), start + duration);
  filter.connect(ctx.destination);

  const partials: [number, number, number][] = [
    [1, peak, duration],
    [2, peak * 0.28, duration * 0.65],
    [2.99, peak * 0.1, duration * 0.42],
  ];

  for (const [ratio, gainPeak, partDuration] of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = ratio === 1 ? "triangle" : "sine";
    osc.frequency.setValueAtTime(frequency * ratio, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + partDuration);
    osc.connect(gain);
    gain.connect(filter);
    osc.start(start);
    osc.stop(start + partDuration + 0.04);
  }
}

export function playClocktowerChime(kind: "night" | "dawn" | "subtle" | "slayer") {
  const ctx = audioContext();
  if (!ctx) return;
  void ctx.resume();
  const t = ctx.currentTime;
  switch (kind) {
    case "subtle":
      bellStrike(ctx, 587.33, t, 0.42, 0.045);
      bellStrike(ctx, 880, t + 0.09, 0.55, 0.032);
      return;
    case "slayer":
      bellStrike(ctx, 440, t, 0.35, 0.065);
      bellStrike(ctx, 311.13, t + 0.14, 0.48, 0.075);
      bellStrike(ctx, 196, t + 0.3, 1.35, 0.095);
      return;
    case "night":
      bellStrike(ctx, 329.63, t, 1.25, 0.065);
      bellStrike(ctx, 293.66, t + 0.32, 1.35, 0.06);
      bellStrike(ctx, 246.94, t + 0.66, 1.8, 0.07);
      return;
    case "dawn":
      bellStrike(ctx, 392, t, 0.9, 0.06);
      bellStrike(ctx, 493.88, t + 0.22, 1.05, 0.055);
      bellStrike(ctx, 587.33, t + 0.46, 1.35, 0.055);
      return;
    default: {
      const exhaustive: never = kind;
      return exhaustive;
    }
  }
}

export function speakHostLine(lines: string | string[]) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  window.speechSynthesis.cancel();
  const voice = pickBestVoice();
  const segments = Array.isArray(lines) ? lines : [lines];
  for (const segment of segments) {
    const trimmed = segment.trim();
    if (!trimmed) continue;
    const utterance = new SpeechSynthesisUtterance(trimmed);
    if (voice) utterance.voice = voice;
    utterance.lang = voice?.lang ?? "en-US";
    utterance.rate = 0.98;
    utterance.pitch = 1.0;
    utterance.volume = 0.95;
    window.speechSynthesis.speak(utterance);
  }
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
