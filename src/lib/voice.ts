import type { Lang } from "../types";

/**
 * Voice layer.
 *
 * Order of preference for every spoken line:
 *   1. A recorded Malayalam clip (best quality, works offline, consistent).
 *   2. The browser's speechSynthesis with an ml-IN voice.
 *   3. Silence, with the line still shown on screen.
 *
 * Recorded clips are keyed by phrase id, e.g. "good" -> /audio/ml/good.mp3.
 * Drop files into public/audio/ml/ and they are picked up automatically.
 */

let enabled = true;
let current: SpeechSynthesisUtterance | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];

const RECORDED = new Set<string>(); // filled by loadRecordedManifest()

export async function loadRecordedManifest(): Promise<void> {
  try {
    const res = await fetch("/audio/ml/manifest.json");
    if (!res.ok) return;
    const list: string[] = await res.json();
    list.forEach((k) => RECORDED.add(k));
  } catch {
    /* no clips yet, fall back to TTS */
  }
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (!cachedVoices.length) cachedVoices = window.speechSynthesis?.getVoices() ?? [];
  const want = lang === "ml" ? "ml" : "en";
  return (
    cachedVoices.find((v) => v.lang.toLowerCase().startsWith(want)) ??
    cachedVoices.find((v) => v.lang.toLowerCase().startsWith("hi")) // closest fallback
  );
}

export function setVoiceEnabled(on: boolean) {
  enabled = on;
  if (!on) stopSpeaking();
}

export function stopSpeaking() {
  if (current && window.speechSynthesis) window.speechSynthesis.cancel();
  current = null;
  const a = document.querySelectorAll<HTMLAudioElement>("audio[data-motive]");
  a.forEach((el) => el.pause());
}

/** Speaks one short line. Long lines are split by the caller. */
export function speak(text: string, lang: Lang = "ml", phraseId?: string): void {
  if (!enabled || !text) return;
  stopSpeaking();

  if (phraseId && RECORDED.has(phraseId)) {
    const audio = new Audio(`/audio/ml/${phraseId}.mp3`);
    audio.dataset.motive = "1";
    void audio.play().catch(() => speakWithTts(text, lang));
    return;
  }
  speakWithTts(text, lang);
}

function speakWithTts(text: string, lang: Lang) {
  if (!window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(lang);
  if (voice) u.voice = voice;
  u.lang = lang === "ml" ? "ml-IN" : "en-IN";
  u.rate = lang === "ml" ? 0.85 : 0.95; // slower for older listeners
  u.pitch = 1;
  current = u;
  window.speechSynthesis.speak(u);
}

export function voicesReady(): Promise<void> {
  return new Promise((resolve) => {
    if (!window.speechSynthesis) return resolve();
    const v = window.speechSynthesis.getVoices();
    if (v.length) {
      cachedVoices = v;
      return resolve();
    }
    window.speechSynthesis.onvoiceschanged = () => {
      cachedVoices = window.speechSynthesis.getVoices();
      resolve();
    };
    setTimeout(resolve, 1500);
  });
}

/**
 * Speech input, used by the help button: "എന്റെ മുട്ടിൽ വേദനയുണ്ട്".
 * We do not try to understand Malayalam freely. We listen for a short list of
 * phrases the app itself taught the patient, and match fuzzily. Anything else
 * falls back to the three-button menu, which always works.
 */
type Recognition = {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: any) => void) | null;
  onerror: ((e: any) => void) | null;
  onend: (() => void) | null;
};

export type HelpIntent = "pain_knee" | "pain_hip" | "pain_ankle" | "how_exercise" | "how_app" | "stop";

const PHRASES: { intent: HelpIntent; words: string[] }[] = [
  { intent: "pain_knee", words: ["മുട്ട്", "കാൽമുട്ട്", "knee"] },
  { intent: "pain_hip", words: ["ഇടുപ്പ്", "hip"] },
  { intent: "pain_ankle", words: ["കണങ്കാൽ", "കാൽ", "ankle"] },
  { intent: "how_exercise", words: ["എങ്ങനെ", "വ്യായാമം", "exercise"] },
  { intent: "how_app", words: ["ആപ്പ്", "app"] },
  { intent: "stop", words: ["നിർത്തുക", "വേണ്ട", "stop"] },
];

export function matchIntent(transcript: string): HelpIntent | null {
  const text = transcript.toLowerCase();
  for (const p of PHRASES) {
    if (p.words.some((w) => text.includes(w))) return p.intent;
  }
  return null;
}

export function listenOnce(
  onResult: (intent: HelpIntent | null, transcript: string) => void
): void {
  const Ctor =
    (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  if (!Ctor) {
    onResult(null, "");
    return;
  }
  const rec: Recognition = new Ctor();
  rec.lang = "ml-IN";
  rec.interimResults = false;
  rec.maxAlternatives = 3;
  rec.continuous = false;
  let done = false;
  rec.onresult = (e: any) => {
    const alts: string[] = Array.from(e.results[0]).map((r: any) => r.transcript);
    const hit = alts.map((a) => matchIntent(a)).find(Boolean) ?? null;
    done = true;
    onResult(hit, alts[0] ?? "");
  };
  rec.onerror = () => {
    if (!done) onResult(null, "");
  };
  rec.onend = () => {
    if (!done) onResult(null, "");
  };
  try {
    rec.start();
  } catch {
    onResult(null, "");
  }
  setTimeout(() => {
    try {
      rec.stop();
    } catch {
      /* already stopped */
    }
  }, 6000);
}
