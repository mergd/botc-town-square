const SOUND_KEY = "town-square-sound";

const STATIC_AUDIO_URLS: Record<string, string> = {
  "Night falls over the town. Eyes down, and check your phones.": "/audio/night-0.mp3",
  "The sun sets. Close your eyes and check your phones.": "/audio/night-1.mp3",
  "Darkness returns to Ravenswood Bluff. Check your phones.": "/audio/night-2.mp3",
  "Good morning, town. Wake up. The night was quiet — no one died.": "/audio/quiet-dawn-0.mp3",
  "Dawn breaks. Everyone look up. Everyone survived the night.": "/audio/quiet-dawn-1.mp3",
  "Dawn breaks. Everyone wake up. Someone did not survive the night.": "/audio/dawn-death.mp3",
  "Game over. Good wins!": "/audio/gameover-good.mp3",
  "Game over. Evil wins!": "/audio/gameover-evil.mp3",
};

let context: AudioContext | null = null;
let speechSeq = 0;
let activeSource: AudioBufferSourceNode | null = null;
let activeAudioEl: HTMLAudioElement | null = null;
let activeObjectUrl: string | null = null;
let activeAbort: AbortController | null = null;

const audioCache = new Map<string, ArrayBuffer>();
const audioInFlight = new Map<string, Promise<ArrayBuffer | null>>();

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

function normalizeLines(lines: string | string[]): string {
  const segments = Array.isArray(lines) ? lines : [lines];
  return segments
    .map((s) => s.replace(/\s+/g, " ").trim())
    .filter(Boolean)
    .join(" ");
}

async function fetchStaticAudio(text: string, signal?: AbortSignal): Promise<ArrayBuffer | null> {
  const url = STATIC_AUDIO_URLS[text];
  if (!url) return null;

  const cached = audioCache.get(url);
  if (cached) return cached;

  let pending = audioInFlight.get(url);
  if (!pending) {
    pending = fetch(url)
      .then(async (res) => {
        if (!res.ok) return null;
        const type = res.headers.get("content-type") ?? "";
        if (!type.startsWith("audio/")) return null;
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0) return null;
        audioCache.set(url, buf);
        return buf;
      })
      .catch(() => null)
      .finally(() => {
        audioInFlight.delete(url);
      });
    audioInFlight.set(url, pending);
  }

  const buf = await pending;
  if (signal?.aborted) return null;
  return buf;
}

export function prefetchHostLines(linesList: (string | string[])[]) {
  if (typeof window === "undefined") return;
  for (const lines of linesList) {
    const text = normalizeLines(lines);
    if (text) void fetchStaticAudio(text);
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

function canPlayUiSound(): boolean {
  if (typeof window === "undefined") return false;
  return loadSoundEnabled();
}

let tickNoiseBuffer: AudioBuffer | null = null;

function getTickNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (tickNoiseBuffer && tickNoiseBuffer.sampleRate === ctx.sampleRate) {
    return tickNoiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.03);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    // Fast-decaying white noise impulse for dry mechanical escapement click
    const env = Math.exp(-i / (ctx.sampleRate * 0.0045));
    data[i] = (Math.random() * 2 - 1) * env;
  }
  tickNoiseBuffer = buffer;
  return buffer;
}

function clockTick(ctx: AudioContext, start: number, secondsLeft: number) {
  const isTick = secondsLeft % 2 === 0;
  const accent = secondsLeft <= 3;

  // 1. Dry mechanical escapement transient (bandpass-filtered noise)
  const noise = ctx.createBufferSource();
  noise.buffer = getTickNoiseBuffer(ctx);
  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.setValueAtTime(isTick ? 2450 : 1900, start);
  bp.Q.setValueAtTime(3.2, start);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(0.0001, start);
  noiseGain.gain.linearRampToValueAtTime(accent ? 0.14 : 0.095, start + 0.0015);
  noiseGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.024);
  noise.connect(bp);
  bp.connect(noiseGain);
  noiseGain.connect(ctx.destination);
  noise.start(start);
  noise.stop(start + 0.03);

  // 2. Warm wooden clock-case body resonance
  const body = ctx.createOscillator();
  const bodyGain = ctx.createGain();
  body.type = "sine";
  body.frequency.setValueAtTime(isTick ? 420 : 345, start);
  body.frequency.exponentialRampToValueAtTime(isTick ? 210 : 175, start + 0.032);
  bodyGain.gain.setValueAtTime(0.0001, start);
  bodyGain.gain.linearRampToValueAtTime(accent ? 0.075 : 0.05, start + 0.002);
  bodyGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.038);
  body.connect(bodyGain);
  bodyGain.connect(ctx.destination);
  body.start(start);
  body.stop(start + 0.045);

  // 3. Subtle brass overtone on final 3 seconds
  if (accent) {
    const ping = ctx.createOscillator();
    const pingGain = ctx.createGain();
    ping.type = "triangle";
    ping.frequency.setValueAtTime(isTick ? 1180 : 1046, start);
    pingGain.gain.setValueAtTime(0.0001, start);
    pingGain.gain.linearRampToValueAtTime(0.018, start + 0.003);
    pingGain.gain.exponentialRampToValueAtTime(0.0001, start + 0.055);
    ping.connect(pingGain);
    pingGain.connect(ctx.destination);
    ping.start(start);
    ping.stop(start + 0.06);
  }
}

function withRunningContext(play: (ctx: AudioContext) => void) {
  const ctx = audioContext();
  if (!ctx) return;
  if (ctx.state === "suspended") {
    void ctx.resume().then(() => play(ctx)).catch(() => undefined);
    return;
  }
  play(ctx);
}

export function playTimerTick(secondsLeft: number) {
  if (!canPlayUiSound()) return;
  withRunningContext((ctx) => clockTick(ctx, ctx.currentTime, secondsLeft));
}

export function playTimerEnd() {
  if (!canPlayUiSound()) return;
  withRunningContext((ctx) => {
    const t = ctx.currentTime;
    bellStrike(ctx, 392, t, 0.55, 0.05);
    bellStrike(ctx, 261.63, t + 0.08, 0.85, 0.04);
  });
}

function cricketsChirp(ctx: AudioContext, start: number) {
  // Two atmospheric clusters of 4 rapid high-pitched cricket pulses
  const clusters = [start + 0.35, start + 0.88];
  for (const clusterStart of clusters) {
    for (let p = 0; p < 4; p++) {
      const t0 = clusterStart + p * 0.048;
      const osc = ctx.createOscillator();
      const bp = ctx.createBiquadFilter();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(4250 + (p % 2) * 90, t0);
      bp.type = "bandpass";
      bp.frequency.setValueAtTime(4300, t0);
      bp.Q.setValueAtTime(6, t0);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.linearRampToValueAtTime(0.022, t0 + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.036);
      osc.connect(bp);
      bp.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.04);
    }
  }
}

function roosterCrow(ctx: AudioContext, start: number) {
  // Playful 4-syllable "cock-a-doodle-doo" formant sweep
  const syllables: { offset: number; dur: number; f0: number; f1: number; peak: number }[] = [
    { offset: 0.05, dur: 0.11, f0: 520, f1: 780, peak: 0.045 },
    { offset: 0.18, dur: 0.09, f0: 660, f1: 580, peak: 0.038 },
    { offset: 0.29, dur: 0.13, f0: 760, f1: 940, peak: 0.05 },
    { offset: 0.45, dur: 0.48, f0: 980, f1: 620, peak: 0.058 },
  ];

  for (const s of syllables) {
    const t0 = start + s.offset;
    const osc = ctx.createOscillator();
    const vib = ctx.createOscillator();
    const vibGain = ctx.createGain();
    const bp = ctx.createBiquadFilter();
    const gain = ctx.createGain();

    osc.type = "sawtooth";
    osc.frequency.setValueAtTime(s.f0, t0);
    osc.frequency.exponentialRampToValueAtTime(s.f1, t0 + s.dur);

    // Subtle vocal vibrato on the held final syllable
    vib.frequency.setValueAtTime(28, t0);
    vibGain.gain.setValueAtTime(s.dur > 0.2 ? 22 : 8, t0);
    vib.connect(vibGain);
    vibGain.connect(osc.frequency);

    bp.type = "bandpass";
    bp.frequency.setValueAtTime(1650, t0);
    bp.Q.setValueAtTime(2.6, t0);

    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.linearRampToValueAtTime(s.peak, t0 + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + s.dur);

    osc.connect(bp);
    bp.connect(gain);
    gain.connect(ctx.destination);

    osc.start(t0);
    vib.start(t0);
    osc.stop(t0 + s.dur + 0.02);
    vib.stop(t0 + s.dur + 0.02);
  }
}

const sfxDecodedCache = new Map<string, AudioBuffer>();

function playSfxUrl(url: string, volume: number, fallback: () => void) {
  const ctx = audioContext();
  if (!ctx) {
    fallback();
    return;
  }
  const playDecoded = (decoded: AudioBuffer) => {
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = decoded;
    src.connect(gain);
    gain.connect(ctx.destination);
    src.start(0);
  };
  const cached = sfxDecodedCache.get(url);
  if (cached) {
    playDecoded(cached);
    return;
  }
  void fetch(url)
    .then((res) => (res.ok ? res.arrayBuffer() : null))
    .then((buf) => (buf ? ctx.decodeAudioData(buf.slice(0)) : null))
    .then((decoded) => {
      if (!decoded) {
        fallback();
        return;
      }
      sfxDecodedCache.set(url, decoded);
      playDecoded(decoded);
    })
    .catch(() => fallback());
}

export function playClocktowerChime(kind: "night" | "dawn" | "subtle" | "slayer" | "winGood" | "winEvil") {
  if (!canPlayUiSound()) return;
  const ctx = audioContext();
  if (!ctx) return;
  void ctx.resume().catch(() => undefined);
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
      playSfxUrl("/audio/sfx-night-crickets.mp3", 0.55, () => cricketsChirp(ctx, ctx.currentTime));
      return;
    case "dawn":
      bellStrike(ctx, 392, t, 0.9, 0.055);
      bellStrike(ctx, 493.88, t + 0.22, 1.05, 0.05);
      bellStrike(ctx, 587.33, t + 0.46, 1.35, 0.05);
      playSfxUrl("/audio/sfx-dawn-rooster.mp3", 0.6, () => roosterCrow(ctx, ctx.currentTime + 0.1));
      return;
    case "winGood":
      // Rising cathedral major fanfare resolving into a warm D-major chord
      bellStrike(ctx, 293.66, t, 0.9, 0.065); // D4
      bellStrike(ctx, 369.99, t + 0.14, 0.95, 0.065); // F#4
      bellStrike(ctx, 440, t + 0.28, 1.1, 0.07); // A4
      bellStrike(ctx, 587.33, t + 0.44, 2.2, 0.085); // D5
      bellStrike(ctx, 739.99, t + 0.46, 2.1, 0.055); // F#5
      bellStrike(ctx, 440, t + 0.46, 2.0, 0.05); // A4 sustain
      return;
    case "winEvil":
      // Descending gothic death knell with ominous low resonance
      bellStrike(ctx, 293.66, t, 1.0, 0.075); // D4
      bellStrike(ctx, 277.18, t + 0.24, 1.1, 0.075); // C#4
      bellStrike(ctx, 207.65, t + 0.5, 1.6, 0.085); // G#3 (tritone)
      bellStrike(ctx, 146.83, t + 0.78, 2.5, 0.11); // D3 toll
      bellStrike(ctx, 110, t + 0.82, 2.4, 0.07); // A2 sub-bell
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
  if (!text || !STATIC_AUDIO_URLS[text]) return;

  stopHostSpeech();
  const token = speechSeq;
  const controller = new AbortController();
  activeAbort = controller;

  void (async () => {
    const buffer = await fetchStaticAudio(text, controller.signal);
    if (token !== speechSeq || !buffer) return;
    await playAudioBuffer(buffer, token);
  })();
}

declare global {
  interface Window {
    webkitAudioContext?: typeof AudioContext;
  }
}
