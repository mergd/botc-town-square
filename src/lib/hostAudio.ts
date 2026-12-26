const SOUND_KEY = "town-square-sound";
const DEFAULT_SPEAKER = "draco";

let context: AudioContext | null = null;
let cachedVoice: SpeechSynthesisVoice | null = null;
let speechSeq = 0;
let activeSource: AudioBufferSourceNode | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeAbort: AbortController | null = null;

const ttsCache = new Map<string, ArrayBuffer>();
const ttsInFlight = new Map<string, Promise<ArrayBuffer | null>>();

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

// Fallback voice scoring if the voice API is unreachable (e.g. offline or local dev).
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
  if (!voice.localService) score += 10;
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

function normalizeLines(lines: string | string[]): string {
  const segments = Array.isArray(lines) ? lines : [lines];
  return segments
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}

async function fetchTtsAudio(text: string, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const cacheKey = `${DEFAULT_SPEAKER}:${text}`;
  const cached = ttsCache.get(cacheKey);
  if (cached) return cached;

  let pending = ttsInFlight.get(cacheKey);
  if (!pending) {
    const url = `/api/tts?speaker=${encodeURIComponent(DEFAULT_SPEAKER)}&text=${encodeURIComponent(text)}`;
    pending = fetch(url)
      .then(async (res) => {
        if (!res.ok) return null;
        const type = res.headers.get("content-type") ?? "";
        if (!type.startsWith("audio/")) return null;
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0) return null;
        if (ttsCache.size > 48) {
          const oldest = ttsCache.keys().next().value;
          if (oldest) ttsCache.delete(oldest);
        }
        ttsCache.set(cacheKey, buf);
        return buf;
      })
      .catch(() => null)
      .finally(() => {
        ttsInFlight.delete(cacheKey);
      });
    ttsInFlight.set(cacheKey, pending);
  }

  const buf = await pending;
  if (signal?.aborted) return null;
  return buf;
}

export function prefetchHostLines(linesList: (string | string[])[]) {
  if (typeof window === "undefined") return;
  for (const lines of linesList) {
    const text = normalizeLines(lines);
    if (text) void fetchTtsAudio(text);
  }
}

export function stopHostSpeech() {
  speechSeq += 1;
  activeAbort?.abort();
  activeAbort = null;
  if (activeSource) {
    try {
      activeSource.stop();
      activeSource.disconnect();
    } catch {
      // ignore if already stopped
    }
    activeSource = null;
  }
  if (activeAudioEl) {
    activeAudioEl.pause();
    activeAudioEl.src = "";
    activeAudioEl = null;
  }
  if (activeObjectUrl) {
    URL.revokeObjectURL(activeObjectUrl);
    activeObjectUrl = null;
  }
  if (typeof window !== "undefined") {
    window.speechSynthesis?.cancel();
  }
}

function speakWithBrowserFallback(lines: string | string[]) {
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

async function playAudioBuffer(buffer: ArrayBuffer, token: number): Promise<boolean> {
  const ctx = audioContext();
  if (ctx) {
    try {
      if (ctx.state === "suspended") await ctx.resume();
      const decoded = await ctx.decodeAudioData(buffer.slice(0));
      if (token !== speechSeq) return true;
      const source = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = 1.0;
      source.buffer = decoded;
      source.connect(gain);
      gain.connect(ctx.destination);
      activeSource = source;
      source.onended = () => {
        if (activeSource === source) activeSource = null;
      };
      source.start(0);
      return true;
    } catch {
      // Fall through to HTMLAudioElement
    }
  }

  if (token !== speechSeq) return true;
  try {
    const url = URL.createObjectURL(new Blob([buffer], { type: "audio/mpeg" }));
    const audio = new Audio(url);
    audio.volume = 0.95;
    activeObjectUrl = url;
    activeAudioEl = audio;
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (activeObjectUrl === url) {
        URL.revokeObjectURL(url);
        activeObjectUrl = null;
      }
    };
    await audio.play();
    return true;
  } catch {
    return false;
  }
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
  if (typeof window === "undefined") return;
  const text = normalizeLines(lines);
  if (!text) return;

  stopHostSpeech();
  const token = speechSeq;
  const controller = new AbortController();
  activeAbort = controller;

  void (async () => {
    const buffer = await fetchTtsAudio(text, controller.signal);
    if (token !== speechSeq) return;
    if (buffer) {
      const played = await playAudioBuffer(buffer, token);
      if (played || token !== speechSeq) return;
    }
    speakWithBrowserFallback(lines);
  })();
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
