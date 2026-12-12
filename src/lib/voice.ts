import { EXERCISE_ANATOMY } from "../data/anatomy";
import type { Exercise, Lang } from "../types";

/**
 * Motive Malayalam-First Voice Layer.
 *
 * Output order of preference:
 *   1. Recorded Malayalam clip (/audio/ml/<phraseId>.mp3) when present.
 *   2. Browser SpeechSynthesis with ml-IN / en-IN voice at calm clinical rate.
 *   3. Always emits live visual captions via subscribeVoice() so guidance works
 *      even on devices without an installed ml-IN TTS voice pack or in noisy rooms.
 */

const VOICE_PREF_KEY = "motive_voice_enabled";

function readInitialVoicePref(): boolean {
  try {
    const raw = localStorage.getItem(VOICE_PREF_KEY);
    return raw === null ? true : raw === "1";
  } catch {
    return true;
  }
}

export interface VoiceStateSnapshot {
  enabled: boolean;
  speaking: boolean;
  listening: boolean;
  text: string;
  interim: string;
  lang: Lang;
  sttSupported: boolean;
}

type VoiceListener = (state: VoiceStateSnapshot) => void;

let enabled = readInitialVoicePref();
let speaking = false;
let listening = false;
let lastText = "";
let interimText = "";
let activeLang: Lang = "ml";
let current: SpeechSynthesisUtterance | null = null;
let captionTimer: ReturnType<typeof setTimeout> | null = null;
let cachedVoices: SpeechSynthesisVoice[] = [];
let activeRecognition: Recognition | null = null;

const RECORDED = new Set<string>();
const listeners = new Set<VoiceListener>();

export function isSttSupported(): boolean {
  if (typeof window === "undefined") return false;
  return Boolean(
    (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition
  );
}

export function getVoiceState(): VoiceStateSnapshot {
  return {
    enabled,
    speaking,
    listening,
    text: lastText,
    interim: interimText,
    lang: activeLang,
    sttSupported: isSttSupported(),
  };
}

function emitVoice() {
  const snap = getVoiceState();
  listeners.forEach((fn) => fn(snap));
}

export function subscribeVoice(fn: VoiceListener): () => void {
  listeners.add(fn);
  fn(getVoiceState());
  return () => {
    listeners.delete(fn);
  };
}

export async function loadRecordedManifest(): Promise<void> {
  try {
    const res = await fetch("/audio/ml/manifest.json");
    if (!res.ok) return;
    const list: string[] = await res.json();
    list.forEach((k) => RECORDED.add(k));
  } catch {
    /* fall back to TTS */
  }
}

function pickVoice(lang: Lang): SpeechSynthesisVoice | undefined {
  if (typeof window === "undefined" || !window.speechSynthesis) return undefined;
  if (!cachedVoices.length) cachedVoices = window.speechSynthesis.getVoices() ?? [];
  const want = lang === "ml" ? "ml" : "en";
  return (
    cachedVoices.find((v) => v.lang.toLowerCase().startsWith(want === "ml" ? "ml" : "en-in")) ??
    cachedVoices.find((v) => v.lang.toLowerCase().startsWith(want)) ??
    cachedVoices.find((v) => v.lang.toLowerCase().startsWith("hi"))
  );
}

export function isVoiceEnabled(): boolean {
  return enabled;
}

export function setVoiceEnabled(on: boolean) {
  enabled = on;
  try {
    localStorage.setItem(VOICE_PREF_KEY, on ? "1" : "0");
  } catch {
    /* ignore */
  }
  if (!on) stopSpeaking();
  emitVoice();
}

export function stopSpeaking() {
  if (captionTimer) {
    clearTimeout(captionTimer);
    captionTimer = null;
  }
  if (typeof window !== "undefined" && window.speechSynthesis) {
    window.speechSynthesis.cancel();
  }
  current = null;
  if (typeof document !== "undefined") {
    const a = document.querySelectorAll<HTMLAudioElement>("audio[data-motive]");
    a.forEach((el) => el.pause());
  }
  if (speaking) {
    speaking = false;
    emitVoice();
  }
}

/** Speaks one clear clinical line and displays a synchronized caption pill. */
export function speak(text: string, lang: Lang = "ml", phraseId?: string): void {
  if (!enabled || !text.trim()) return;
  stopSpeaking();

  lastText = text.trim();
  activeLang = lang;
  speaking = true;
  emitVoice();

  // Safety auto-clear so caption never gets stuck if TTS engine stalls silently
  const fallbackMs = Math.min(12000, Math.max(3200, text.length * 75));
  captionTimer = setTimeout(() => {
    speaking = false;
    emitVoice();
  }, fallbackMs);

  if (phraseId && RECORDED.has(phraseId)) {
    const audio = new Audio(`/audio/ml/${phraseId}.mp3`);
    audio.dataset.motive = "1";
    audio.onended = () => {
      if (captionTimer) clearTimeout(captionTimer);
      speaking = false;
      emitVoice();
    };
    void audio.play().catch(() => speakWithTts(text, lang));
    return;
  }
  speakWithTts(text, lang);
}

function speakWithTts(text: string, lang: Lang) {
  if (typeof window === "undefined" || !window.speechSynthesis) return;
  const u = new SpeechSynthesisUtterance(text);
  const voice = pickVoice(lang);
  if (voice) u.voice = voice;
  u.lang = lang === "ml" ? "ml-IN" : "en-IN";
  u.rate = lang === "ml" ? 0.88 : 0.96;
  u.pitch = 1;
  u.onend = () => {
    if (captionTimer) clearTimeout(captionTimer);
    speaking = false;
    emitVoice();
  };
  u.onerror = () => {
    if (captionTimer) clearTimeout(captionTimer);
    speaking = false;
    emitVoice();
  };
  current = u;
  window.speechSynthesis.speak(u);
}

export function voicesReady(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.speechSynthesis) return resolve();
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

// ============================================================================
//  Bilingual Speech Input (Malayalam + Manglish + English)
// ============================================================================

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

export type HelpIntent =
  | "pain_knee"
  | "pain_hip"
  | "pain_ankle"
  | "pain_thigh"
  | "pain_shoulder"
  | "pain_elbow"
  | "pain_wrist"
  | "pain_sharp"
  | "pain_swelling"
  | "pain_general"
  | "check_camera"
  | "how_exercise"
  | "how_app"
  | "start_session"
  | "milestone"
  | "progress"
  | "anatomy"
  | "repeat"
  | "stop";

const PHRASES: { intent: HelpIntent; words: string[] }[] = [
  {
    intent: "pain_sharp",
    words: ["കടുത്ത", "കുത്തുന്ന", "കൂടുതൽ വേദന", "sharp", "severe", "stabbing", "burning", "unbearable"],
  },
  {
    intent: "pain_swelling",
    words: ["വീക്കം", "നീര്", "ചുവപ്പ്", "swelling", "swollen", "redness", "veekkam"],
  },
  {
    intent: "pain_knee",
    words: ["മുട്ട്", "കാൽമുട്ട്", "mutt", "muttu", "knee"],
  },
  {
    intent: "pain_hip",
    words: ["ഇടുപ്പ്", "idupp", "iduppu", "hip", "groin"],
  },
  {
    intent: "pain_thigh",
    words: ["തുട", "thuda", "thigh", "quad", "hamstring"],
  },
  {
    intent: "pain_ankle",
    words: ["കണങ്കാൽ", "പാദം", "കാൽ", "kanankal", "ankle", "foot", "calf", "shin"],
  },
  {
    intent: "pain_shoulder",
    words: ["തോൾ", "thol", "shoulder", "deltoid"],
  },
  {
    intent: "pain_elbow",
    words: ["കൈമുട്ട്", "kaimuttu", "elbow", "biceps"],
  },
  {
    intent: "pain_wrist",
    words: ["മണിബന്ധം", "കൈത്തണ്ട", "കൈപ്പത്തി", "manibandham", "wrist", "forearm", "hand"],
  },
  {
    intent: "check_camera",
    words: ["ക്യാമറ", "വീഡിയോ", "ശരിയാണോ", "പരിശോധിക്കൂ", "camera", "video", "check", "form", "wrong"],
  },
  {
    intent: "start_session",
    words: ["തുടങ്ങാം", "തുടങ്ങുക", "വ്യായാമം ചെയ്യാം", "thudangam", "start", "begin", "ready"],
  },
  {
    intent: "milestone",
    words: ["ലക്ഷ്യം", "മൈൽസ്റ്റോൺ", "ആഴ്ച", "lakshyam", "milestone", "goal", "week"],
  },
  {
    intent: "progress",
    words: ["പുരോഗതി", "റിപ്പോർട്ട്", "ചാർട്ട്", "purogathi", "progress", "report", "pdf"],
  },
  {
    intent: "anatomy",
    words: ["3d", "അനാട്ടമി", "പേശി", "എല്ല്", "anatomy", "muscle", "body", "model"],
  },
  {
    intent: "how_exercise",
    words: ["എങ്ങനെ", "ചെയ്യണം", "കാണിക്കൂ", "engane", "how", "exercise", "demonstrate"],
  },
  {
    intent: "how_app",
    words: ["ആപ്പ്", "സഹായം", "app", "help", "button"],
  },
  {
    intent: "repeat",
    words: ["വീണ്ടും", "ആവർത്തിക്കൂ", "പറയൂ", "repeat", "again", "say again"],
  },
  {
    intent: "stop",
    words: ["നിർത്തുക", "വേണ്ട", "മതി", "nirthu", "mathi", "stop", "pause", "rest"],
  },
  {
    intent: "pain_general",
    words: ["വേദന", "ബുദ്ധിമുട്ട്", "അസ്വസ്ഥത", "vedana", "pain", "hurt", "hurts", "ache", "sore"],
  },
];

export function matchIntent(transcript: string): HelpIntent | null {
  const text = transcript.toLowerCase().trim();
  if (!text) return null;
  for (const p of PHRASES) {
    if (p.words.some((w) => text.includes(w))) return p.intent;
  }
  return null;
}

export function stopListening(): void {
  if (activeRecognition) {
    try {
      activeRecognition.stop();
    } catch {
      /* ignore */
    }
    activeRecognition = null;
  }
  if (listening) {
    listening = false;
    interimText = "";
    emitVoice();
  }
}

export function listenOnce(
  onResult: (intent: HelpIntent | null, transcript: string) => void,
  lang: Lang = "ml",
  onInterim?: (partial: string) => void
): void {
  stopSpeaking();
  stopListening();

  const Ctor =
    (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
  if (!Ctor) {
    onResult(null, "");
    return;
  }

  const rec: Recognition = new Ctor();
  activeRecognition = rec;
  rec.lang = lang === "ml" ? "ml-IN" : "en-IN";
  rec.interimResults = true;
  rec.maxAlternatives = 3;
  rec.continuous = false;

  listening = true;
  interimText = "";
  activeLang = lang;
  emitVoice();

  let done = false;
  let bestTranscript = "";

  const finish = (intent: HelpIntent | null, tx: string) => {
    if (done) return;
    done = true;
    activeRecognition = null;
    listening = false;
    interimText = "";
    emitVoice();
    onResult(intent, tx);
  };

  rec.onresult = (e: any) => {
    const res = e.results[e.results.length - 1];
    const alts: string[] = Array.from(res).map((r: any) => String(r.transcript || ""));
    bestTranscript = alts[0] ?? bestTranscript;
    interimText = bestTranscript;
    emitVoice();
    onInterim?.(bestTranscript);

    if (res.isFinal) {
      const hit = alts.map((a) => matchIntent(a)).find(Boolean) ?? null;
      finish(hit, bestTranscript);
    }
  };
  rec.onerror = () => finish(matchIntent(bestTranscript), bestTranscript);
  rec.onend = () => finish(matchIntent(bestTranscript), bestTranscript);

  try {
    rec.start();
  } catch {
    finish(null, "");
    return;
  }

  setTimeout(() => {
    if (!done) {
      try {
        rec.stop();
      } catch {
        finish(matchIntent(bestTranscript), bestTranscript);
      }
    }
  }, 6500);
}

// ============================================================================
//  Clinical Pain-Site Triage & Real-Time Camera Check Recommendation
// ============================================================================

export type PainSite =
  | "knee"
  | "hip"
  | "thigh"
  | "ankle"
  | "shoulder"
  | "elbow"
  | "forearm"
  | "wrist"
  | "sharp"
  | "swelling";

export interface PainTriageResult {
  severity: "expected_ache" | "caution" | "red_flag";
  title: { ml: string; en: string };
  recommendation: { ml: string; en: string };
  suggestCameraCheck: boolean;
  logNote: string;
}

const EXPECTED_SITES: Record<Exercise["id"], PainSite[]> = {
  ankle_pump: ["ankle"],
  quad_set: ["thigh"],
  isometric_adduction: ["thigh"],
  heel_slide: ["thigh", "knee"],
  terminal_knee_extension: ["thigh"],
  seated_knee_extension: ["thigh"],
  sit_to_stand: ["thigh", "hip"],
  side_lying_hip_abduction: ["hip", "thigh"],
  standing_hip_abduction: ["hip", "thigh"],
  heel_raise: ["ankle"],
  elbow_flexion: ["elbow", "forearm"],
  shoulder_abduction: ["shoulder"],
  wrist_extension: ["forearm", "wrist"],
};

export function triagePainReport(site: PainSite, exercise: Exercise): PainTriageResult {
  const anatomy = EXERCISE_ANATOMY[exercise.id];

  if (site === "sharp" || site === "swelling") {
    return {
      severity: "red_flag",
      title: {
        ml: "ഉടൻ നിർത്തി വിശ്രമിക്കുക",
        en: "Stop immediately and rest",
      },
      recommendation: {
        ml: "കടുത്ത വേദനയോ വീക്കമോ സാധാരണ പേശി ക്ഷീണമല്ല. ഇന്ന് വ്യായാമം നിർത്തി ഐസ്/വിശ്രമം എടുത്ത ശേഷം ഫിസിയോതെറാപ്പിസ്റ്റിനെ അറിയിക്കുക.",
        en: "Sharp pain or swelling is not normal muscle work. Stop today's exercise, rest, and inform your physiotherapist.",
      },
      suggestCameraCheck: false,
      logNote: `Patient reported ${site} during ${exercise.name.en}; stopped safely.`,
    };
  }

  const expected = EXPECTED_SITES[exercise.id]?.includes(site) ?? false;

  if (expected) {
    return {
      severity: "expected_ache",
      title: {
        ml: "ഇത് പ്രവർത്തിക്കുന്ന ചുവപ്പ് പേശിയാണ്",
        en: "This matches the working red muscle zone",
      },
      recommendation: {
        ml: `${anatomy.painWorkNote.ml} വേദന മിതമാണെങ്കിൽ, ക്യാമറ പരിശോധനയിലൂടെ നിങ്ങളുടെ ചലനകോൺ സുരക്ഷിത പരിധിയിലാണോ എന്ന് തത്സമയം നോക്കാം.`,
        en: `${anatomy.painWorkNote.en} If the ache is mild, let's check your movement live with the camera to make sure you stay inside your safe angle limit.`,
      },
      suggestCameraCheck: true,
      logNote: `Mild expected muscle ache at ${site} during ${exercise.name.en}.`,
    };
  }

  return {
    severity: "caution",
    title: {
      ml: "ചലനരീതി പരിശോധിക്കാം അല്ലെങ്കിൽ വിശ്രമിക്കാം",
      en: "Check form carefully or pause",
    },
    recommendation: {
      ml: `ഈ വ്യായാമത്തിൽ (${exercise.name.ml}) ${site} ഭാഗത്ത് വേദന സാധാരണമല്ല. സന്ധി അമിതമായി വളയുന്നുണ്ടോ എന്ന് ക്യാമറയിലൂടെ പതുക്കെ പരിശോധിക്കാം, അല്ലെങ്കിൽ ഇപ്പോൾ നിർത്തി വിശ്രമിക്കാം.`,
      en: `Pain in the ${site} is off-target for ${exercise.name.en}. You can verify your alignment slowly on camera to spot any form error, or stop and rest now.`,
    },
    suggestCameraCheck: true,
    logNote: `Off-target discomfort reported at ${site} during ${exercise.name.en}.`,
  };
}
