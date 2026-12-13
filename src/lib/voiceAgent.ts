import { EXERCISE_ANATOMY } from "../data/anatomy";
import { EXERCISES } from "../data/exercises";
import { familyVoicesFor, sessionsFor } from "./db";
import { computeOverallRomGain, evaluateMilestones } from "./milestones";
import { matchIntent, triagePainReport, type HelpIntent } from "./voice";
import type { Exercise, Lang, Patient, Plan, Session } from "../types";

export type VoiceActionType =
  | "NONE"
  | "START_SESSION"
  | "OPEN_ANATOMY"
  | "OPEN_PROGRESS"
  | "OPEN_THERAPIST"
  | "OPEN_CAMERA_CHECK"
  | "SET_SLOW_DEMO"
  | "PAUSE_OR_STOP"
  | "LOG_PAIN_NOTE"
  | "RED_FLAG_STOP"
  | "PLAY_FAMILY_VOICE"
  | "SHARE_WHATSAPP";

export interface VoiceHistoryTurn {
  role: "user" | "assistant";
  content: string;
}

export interface PatientVoiceContext {
  lang: Lang;
  currentScreen: string;
  phase: "immobilization" | "mobilization";
  condition: string;
  affectedSide: "left" | "right";
  currentWeek: number;
  weekGoal?: string;
  todayDone: boolean;
  sessions14d: number;
  romGainDeg: number;
  latestPainBefore?: number | null;
  latestPainAfter?: number | null;
  planExercises: string[];
  hasFamilyVoice?: boolean;
  hasTherapistPhone?: boolean;
  activeExercise?: {
    id: string;
    name: string;
    targetAngle: number;
    expectedMuscles: string;
    precaution: string;
    setup: string;
  };
}

export interface VoiceAgentReply {
  reply: string;
  action: VoiceActionType;
  clinicalNote?: string;
  source: "sarvam" | "safety_guard" | "local_fallback";
  quotaExhausted?: boolean;
}

const LOCAL_RED_FLAG_WORDS = [
  "കടുത്ത വേദന",
  "കുത്തുന്ന",
  "സഹിക്കാൻ പറ്റാത്ത",
  "വീക്കം",
  "നീര്",
  "ചുവപ്പ്",
  "മരവിപ്പ്",
  "വീണു",
  "പനി",
  "sharp pain",
  "stabbing",
  "unbearable",
  "severe pain",
  "swollen",
  "swelling",
  "redness",
  "numbness",
  "tingling",
  "i fell",
  "fell down",
  "fever",
  "veekkam",
  "maravippu",
  "kuthunna",
];

function isLocalRedFlag(text: string): boolean {
  const lower = text.toLowerCase();
  return LOCAL_RED_FLAG_WORDS.some((w) => lower.includes(w));
}

export async function buildPatientVoiceContext(opts: {
  patient: Patient;
  plan: Plan | null;
  lang: Lang;
  currentScreen: string;
  activeExercise?: Exercise;
}): Promise<{ ctx: PatientVoiceContext; sessions: Session[] }> {
  const { patient, plan, lang, currentScreen, activeExercise } = opts;
  const [sessions, familyNotes] = patient.id
    ? await Promise.all([
        sessionsFor(patient.id, 365).catch(() => [] as Session[]),
        familyVoicesFor(patient.id).catch(() => []),
      ])
    : [[], []];

  const now = Date.now();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const todayDone = sessions.some((s) => s.startedAt >= todayStart.getTime());
  const cutoff14d = now - 14 * 864e5;
  const sessions14d = sessions.filter((s) => s.startedAt >= cutoff14d).length;
  const romGainDeg = computeOverallRomGain(sessions);
  const latest = sessions[sessions.length - 1];

  const milestoneEval = plan ? evaluateMilestones(plan, sessions) : null;
  const currentWeek = milestoneEval?.activeWeek ?? plan?.activeWeek ?? 1;
  const currentWeekCard = milestoneEval?.weeks.find((w) => w.week === currentWeek);

  const planExercises = (plan?.items ?? []).map((it) => {
    const ex = EXERCISES[it.exerciseId];
    return `${ex.name[lang]} (${it.sets}x${it.reps}, target ${ex.angle.targetAngle}°)`;
  });

  const activeBlock = activeExercise
    ? {
        id: activeExercise.id,
        name: activeExercise.name[lang],
        targetAngle: activeExercise.angle.targetAngle,
        expectedMuscles: EXERCISE_ANATOMY[activeExercise.id].activeSummary[lang],
        precaution: EXERCISE_ANATOMY[activeExercise.id].clinical.precaution[lang],
        setup: activeExercise.setup[lang],
      }
    : undefined;

  return {
    sessions,
    ctx: {
      lang,
      currentScreen,
      phase: patient.phase,
      condition: patient.condition,
      affectedSide: patient.affectedSide,
      currentWeek,
      weekGoal: currentWeekCard?.milestone[lang],
      todayDone,
      sessions14d,
      romGainDeg,
      latestPainBefore: latest?.painBefore ?? null,
      latestPainAfter: latest?.painAfter ?? null,
      planExercises,
      hasFamilyVoice: familyNotes.length > 0,
      hasTherapistPhone: Boolean(patient.therapistPhone?.replace(/[^\d+]/g, "").length),
      activeExercise: activeBlock,
    },
  };
}

function localFallbackReply(
  transcript: string,
  ctx: PatientVoiceContext,
  activeExercise?: Exercise
): VoiceAgentReply {
  const lang = ctx.lang;
  const lower = transcript.toLowerCase();

  if (isLocalRedFlag(transcript)) {
    return {
      reply:
        lang === "ml"
          ? "കടുത്ത വേദനയോ വീക്കമോ ഉണ്ടെങ്കിൽ ഉടൻ വ്യായാമം നിർത്തി വിശ്രമിക്കുക. ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കുക."
          : "With sharp pain or swelling, stop exercising immediately, rest, and contact your physiotherapist.",
      action: "RED_FLAG_STOP",
      clinicalNote: `Local red-flag caught: "${transcript.slice(0, 120)}"`,
      source: "safety_guard",
    };
  }

  // Family voice or WhatsApp update requests
  if (
    lower.includes("കുടുംബ") ||
    lower.includes("ശബ്ദം") ||
    lower.includes("family voice") ||
    lower.includes("encouragement")
  ) {
    return {
      reply: ctx.hasFamilyVoice
        ? lang === "ml"
          ? "കുടുംബത്തിന്റെ പ്രോത്സാഹന സന്ദേശം ഇപ്പോൾ കേൾപ്പിക്കാം."
          : "Playing your family encouragement voice note now."
        : lang === "ml"
        ? "കുടുംബത്തിന്റെ ശബ്ദ സന്ദേശം ഇതുവരെ റെക്കോർഡ് ചെയ്തിട്ടില്ല. ഹോം സ്ക്രീനിൽ ചേർക്കാം."
        : "No family voice note is saved yet. You can record one on the Home screen.",
      action: ctx.hasFamilyVoice ? "PLAY_FAMILY_VOICE" : "NONE",
      source: "local_fallback",
    };
  }

  if (
    lower.includes("whatsapp") ||
    lower.includes("വാട്സ്ആപ്പ്") ||
    lower.includes("മകന്") ||
    lower.includes("മകൾക്ക്") ||
    lower.includes("share") ||
    lower.includes("update family")
  ) {
    return {
      reply:
        lang === "ml"
          ? "കുടുംബാംഗത്തിന് ഇന്നത്തെ പുരോഗതി WhatsApp-ൽ തയ്യാറാക്കുന്നു."
          : "Opening your recovery update for WhatsApp now.",
      action: "SHARE_WHATSAPP",
      source: "local_fallback",
    };
  }

  if (
    lower.includes("പതുക്കെ") ||
    lower.includes("slow") ||
    lower.includes("0.5")
  ) {
    return {
      reply:
        lang === "ml"
          ? "ശരി, വളരെ പതുക്കെ നിയന്ത്രണത്തോടെ ചലിപ്പിക്കൂ."
          : "Okay, let's slow the pace down and move gently.",
      action: "SET_SLOW_DEMO",
      source: "local_fallback",
    };
  }

  const intent: HelpIntent | null = matchIntent(transcript);

  if (intent === "start_session") {
    if (ctx.phase === "immobilization") {
      return {
        reply:
          lang === "ml"
            ? "നിങ്ങളുടെ കേസ് ഇപ്പോൾ ഇമ്മൊബിലൈസേഷൻ വിശ്രമ ഘട്ടത്തിലാണ്. ഫിസിയോതെറാപ്പിസ്റ്റ് അനുമതി നൽകിയ ശേഷം തുടങ്ങാം."
            : "Your case is in the immobilization phase. Active exercises stay locked until your physiotherapist clears mobilization.",
        action: "NONE",
        source: "local_fallback",
      };
    }
    return {
      reply:
        lang === "ml"
          ? "ശരി, ഇന്നത്തെ സുരക്ഷിത വ്യായാമ സെഷൻ തുടങ്ങാം."
          : "Starting today's guided physiotherapy session now.",
      action: "START_SESSION",
      source: "local_fallback",
    };
  }

  if (intent === "check_camera") {
    return {
      reply:
        lang === "ml"
          ? "ക്യാമറ പരിശോധന തുറക്കുന്നു. ഒരു തവണ പതുക്കെ ചെയ്യൂ."
          : "Opening Camera Form Check so Motive can verify your joint angle.",
      action: "OPEN_CAMERA_CHECK",
      source: "local_fallback",
    };
  }

  if (intent === "anatomy" || intent === "how_exercise") {
    return {
      reply: activeExercise
        ? `${activeExercise.setup[lang]} ${activeExercise.cues[lang][0] ?? ""}`
        : lang === "ml"
        ? "3D അനാട്ടമി മാർഗ്ഗദർശി തുറക്കുന്നു."
        : "Opening the 3D anatomy demonstration.",
      action: activeExercise ? "NONE" : "OPEN_ANATOMY",
      source: "local_fallback",
    };
  }

  if (intent === "milestone" || intent === "progress") {
    return {
      reply:
        lang === "ml"
          ? `നിങ്ങൾ ആഴ്ച ${ctx.currentWeek}-ലാണ്. കഴിഞ്ഞ 14 ദിവസത്തിൽ ${ctx.sessions14d} സെഷനുകൾ ചെയ്തു, ചലനപരിധി +${ctx.romGainDeg} ഡിഗ്രി മെച്ചപ്പെട്ടു.`
          : `You are in Week ${ctx.currentWeek} with ${ctx.sessions14d} sessions in the last 14 days and +${ctx.romGainDeg} degrees of movement gain.`,
      action: intent === "progress" ? "OPEN_PROGRESS" : "NONE",
      source: "local_fallback",
    };
  }

  if (intent === "stop") {
    return {
      reply:
        lang === "ml"
          ? "ശരി, ഇപ്പോൾ നിർത്തി വിശ്രമിക്കാം."
          : "Okay, stopping safely so you can rest.",
      action: "PAUSE_OR_STOP",
      source: "local_fallback",
    };
  }

  if (
    activeExercise &&
    (intent === "pain_knee" ||
      intent === "pain_hip" ||
      intent === "pain_thigh" ||
      intent === "pain_ankle" ||
      intent === "pain_shoulder" ||
      intent === "pain_elbow" ||
      intent === "pain_wrist")
  ) {
    const site = intent.replace("pain_", "") as
      | "knee"
      | "hip"
      | "thigh"
      | "ankle"
      | "shoulder"
      | "elbow"
      | "wrist";
    const tri = triagePainReport(site, activeExercise);
    return {
      reply: `${tri.title[lang]}. ${tri.recommendation[lang]}`,
      action: tri.suggestCameraCheck ? "OPEN_CAMERA_CHECK" : "LOG_PAIN_NOTE",
      clinicalNote: tri.logNote,
      source: "local_fallback",
    };
  }

  if (intent === "pain_general") {
    return {
      reply:
        lang === "ml"
          ? "വേദന എവിടെയാണ് എന്ന് പറയൂ. മിതമായ പേശി വലിച്ചിൽ ആണെങ്കിൽ ക്യാമറ പരിശോധിക്കാം; കടുത്ത വേദനയാണെങ്കിൽ ഇന്ന് വിശ്രമിക്കണം."
          : "Tell me where it hurts. Mild working-muscle ache can be checked on camera; sharp pain means stop and rest today.",
      action: "LOG_PAIN_NOTE",
      clinicalNote: `Patient mentioned pain: "${transcript.slice(0, 120)}"`,
      source: "local_fallback",
    };
  }

  return {
    reply:
      lang === "ml"
        ? `നിങ്ങൾ ആഴ്ച ${ctx.currentWeek} പുനരധിവാസത്തിലാണ് (${ctx.sessions14d} സെഷൻ, +${ctx.romGainDeg}° മാറ്റം). വ്യായാമം തുടങ്ങാനോ വേദന പരിശോധിക്കാനോ എന്നോട് ചോദിക്കാം.`
        : `You are on Week ${ctx.currentWeek} (${ctx.sessions14d} recent sessions, +${ctx.romGainDeg}° ROM gain). Ask me to start a session, check pain, or explain any exercise.`,
    action: "NONE",
    source: "local_fallback",
  };
}

/**
 * Hybrid Clinical Voice Agent:
 *   1. Deterministic 0ms local red-flag guard (always active, online or offline).
 *   2. Sarvam AI `sarvam-105b-conversations` via `/api/voice-agent` when online.
 *   3. Automatic local clinical fallback when offline, unconfigured, or out of credits (402).
 */
export async function askVoiceAgent(opts: {
  transcript: string;
  ctx: PatientVoiceContext;
  history?: VoiceHistoryTurn[];
  activeExercise?: Exercise;
}): Promise<VoiceAgentReply> {
  const { transcript, ctx, history = [], activeExercise } = opts;
  const clean = transcript.trim();
  if (!clean) {
    return {
      reply:
        ctx.lang === "ml"
          ? "ഒന്നും കേട്ടില്ല. ഒരിക്കൽ കൂടി പതുക്കെ പറയാമോ?"
          : "I didn't catch that. Could you speak once more?",
      action: "NONE",
      source: "local_fallback",
    };
  }

  if (isLocalRedFlag(clean)) {
    return localFallbackReply(clean, ctx, activeExercise);
  }

  if (typeof navigator !== "undefined" && !navigator.onLine) {
    return localFallbackReply(clean, ctx, activeExercise);
  }

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 14000);
    const res = await fetch("/api/voice-agent", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      signal: controller.signal,
      body: JSON.stringify({
        transcript: clean,
        lang: ctx.lang,
        context: ctx,
        history: history.slice(-4),
      }),
    });
    clearTimeout(timer);

    if (!res.ok) {
      const fallback = localFallbackReply(clean, ctx, activeExercise);
      if (res.status === 402) fallback.quotaExhausted = true;
      return fallback;
    }

    const data = (await res.json()) as {
      reply?: string;
      action?: VoiceActionType;
      clinicalNote?: string;
      source?: "sarvam" | "safety_guard";
    };

    if (!data.reply) {
      return localFallbackReply(clean, ctx, activeExercise);
    }

    return {
      reply: data.reply,
      action: data.action ?? "NONE",
      clinicalNote: data.clinicalNote,
      source: data.source ?? "sarvam",
    };
  } catch {
    return localFallbackReply(clean, ctx, activeExercise);
  }
}

export function openFamilyWhatsAppUpdate(
  patient: Patient,
  ctx: PatientVoiceContext
): void {
  const msg =
    ctx.lang === "ml"
      ? `Motive പുരോഗതി അപ്ഡേറ്റ് (${patient.name}): ആഴ്ച ${ctx.currentWeek} · കഴിഞ്ഞ 14 ദിവസത്തിൽ ${ctx.sessions14d} വ്യായാമ സെഷനുകൾ പൂർത്തിയാക്കി · ചലനപരിധി മാറ്റം +${ctx.romGainDeg}°. സുരക്ഷിതമായി പുരോഗമിക്കുന്നു!`
      : `Motive Rehab Update (${patient.nameEn || patient.name}): Week ${ctx.currentWeek} · ${ctx.sessions14d} sessions completed in the last 14 days · +${ctx.romGainDeg}° movement gain. Recovering safely!`;
  const url = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  window.open(url, "_blank", "noopener,noreferrer");
}

export async function playLatestFamilyVoice(patientId?: number): Promise<boolean> {
  if (!patientId) return false;
  try {
    const notes = await familyVoicesFor(patientId);
    const latest = notes[0];
    if (!latest?.audioDataUrl) return false;
    const audio = new Audio(latest.audioDataUrl);
    await audio.play();
    return true;
  } catch {
    return false;
  }
}
