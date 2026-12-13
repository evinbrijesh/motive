export type VoiceLang = "ml" | "en";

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
  lang: VoiceLang;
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

export interface VoiceAgentRequest {
  transcript: string;
  lang: VoiceLang;
  context: PatientVoiceContext;
  history?: VoiceHistoryTurn[];
}

export interface VoiceAgentResponse {
  reply: string;
  action: VoiceActionType;
  clinicalNote?: string;
  source: "sarvam" | "safety_guard";
  model?: string;
}

const ALLOWED_ACTIONS = new Set<VoiceActionType>([
  "NONE",
  "START_SESSION",
  "OPEN_ANATOMY",
  "OPEN_PROGRESS",
  "OPEN_THERAPIST",
  "OPEN_CAMERA_CHECK",
  "SET_SLOW_DEMO",
  "PAUSE_OR_STOP",
  "LOG_PAIN_NOTE",
  "RED_FLAG_STOP",
  "PLAY_FAMILY_VOICE",
  "SHARE_WHATSAPP",
]);

const RED_FLAG_PATTERNS = [
  "കടുത്ത വേദന",
  "കുത്തുന്ന വേദന",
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

const MOTIVE_KEYTERMS = [
  "Motive",
  "physiotherapist",
  "quad set",
  "heel slide",
  "knee",
  "hip",
  "ankle",
  "shoulder",
  "elbow",
  "wrist",
  "camera",
  "milestone",
  "മുട്ട്",
  "കാൽമുട്ട്",
  "ഇടുപ്പ്",
  "തുട",
  "കണങ്കാൽ",
  "തോൾ",
  "കൈമുട്ട്",
  "വേദന",
  "വീക്കം",
  "വ്യായാമം",
  "ക്യാമറ",
  "ലക്ഷ്യം",
  "നിർത്തുക",
];

const SARVAM_CHAT_TIMEOUT_MS = 12000;
const SARVAM_STT_TIMEOUT_MS = 14000;

class UpstreamTimeoutError extends Error {}

async function fetchWithTimeout(
  url: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } catch (err) {
    if (err instanceof Error && err.name === "AbortError") {
      throw new UpstreamTimeoutError(`Request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function detectHardRedFlag(text: string): boolean {
  const lower = text.toLowerCase();
  return RED_FLAG_PATTERNS.some((p) => lower.includes(p));
}

function buildSystemPrompt(ctx: PatientVoiceContext): string {
  const langRule =
    ctx.lang === "ml"
      ? "Reply ONLY in natural, warm, respectful Kerala Malayalam (plain spoken Malayalam, no markdown, no bullets, no emojis). Keep the reply to 1-2 short calm sentences (under 155 characters) so it speaks clearly aloud."
      : "Reply ONLY in calm, warm, simple Indian English (no markdown, no bullets, no emojis). Keep the reply to 1-2 short sentences (under 155 characters) so it speaks clearly aloud.";

  const exBlock = ctx.activeExercise
    ? `Active exercise right now: ${ctx.activeExercise.name} (target ${ctx.activeExercise.targetAngle} deg). Expected working muscles: ${ctx.activeExercise.expectedMuscles}. Clinical precaution: ${ctx.activeExercise.precaution}. Setup: ${ctx.activeExercise.setup}.`
    : "No active exercise running right now.";

  return [
    "You are Motive, a clinical home-physiotherapy voice companion for post-fracture recovery in Kerala.",
    langRule,
    "HARD CLINICAL SAFETY RULES:",
    "1. NEVER prescribe new exercises, NEVER add extra reps/sets, NEVER diagnose, and NEVER recommend medicines or painkillers.",
    "2. If patient phase is 'immobilization', NEVER choose START_SESSION; gently explain exercises stay locked until their physiotherapist clears mobilization.",
    "3. If patient reports sharp/severe pain, swelling, redness, numbness, fever, or a fall, ALWAYS choose action 'RED_FLAG_STOP' and tell them to stop safely and contact their physiotherapist.",
    "4. If patient feels mild soreness in the expected working muscle during an exercise, reassure them calmly and set clinicalNote. If pain is in an unexpected joint, suggest checking form via action 'OPEN_CAMERA_CHECK' and set clinicalNote.",
    "5. Use ONLY the patient's real numbers below when discussing progress; never invent stats.",
    "",
    "PATIENT CONTEXT (sanitized, no PII):",
    `- Screen: ${ctx.currentScreen}`,
    `- Phase: ${ctx.phase}`,
    `- Condition: ${ctx.condition} (${ctx.affectedSide} side)`,
    `- Milestone Week: Week ${ctx.currentWeek}${ctx.weekGoal ? ` (${ctx.weekGoal})` : ""}`,
    `- Done today: ${ctx.todayDone ? "yes" : "no"} | Sessions (14d): ${ctx.sessions14d} | ROM gain: +${ctx.romGainDeg} deg`,
    `- Latest pain: before=${ctx.latestPainBefore ?? "n/a"}/10, after=${ctx.latestPainAfter ?? "n/a"}/10`,
    `- Prescribed plan: ${ctx.planExercises.join(", ") || "none"}`,
    `- Family voice note saved: ${ctx.hasFamilyVoice ? "yes" : "no"}`,
    `- ${exBlock}`,
    "",
    "Respond strictly as a JSON object with keys:",
    '{"reply": "<1-2 short calm sentences>", "action": "<one allowed action>", "clinicalNote": "<optional short English clinical note for physiotherapist PDF report, or empty string>"}',
    "Allowed actions: NONE, START_SESSION, OPEN_ANATOMY, OPEN_PROGRESS, OPEN_THERAPIST, OPEN_CAMERA_CHECK, SET_SLOW_DEMO, PAUSE_OR_STOP, LOG_PAIN_NOTE, RED_FLAG_STOP, PLAY_FAMILY_VOICE, SHARE_WHATSAPP.",
  ].join("\n");
}

function parseJsonObject(raw: string): Record<string, unknown> | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
  try {
    return JSON.parse(cleaned) as Record<string, unknown>;
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;
      } catch {
        // Fall through to partial extraction
      }
    }
    // Recover complete or truncated "reply" / "action" fields without leaking JSON syntax
    const replyMatch = cleaned.match(/"reply"\s*:\s*"((?:\\.|[^"\\])*)"?/s);
    const actionMatch = cleaned.match(/"action"\s*:\s*"([A-Z_]+)"/);
    if (!replyMatch && !actionMatch) return null;
    const out: Record<string, unknown> = {};
    if (replyMatch) {
      out.reply = replyMatch[1]
        .replace(/\\"/g, '"')
        .replace(/\\n/g, " ")
        .trim();
    }
    if (actionMatch) out.action = actionMatch[1];
    return out;
  }
}

export async function runVoiceAgent(
  body: VoiceAgentRequest,
  apiKey: string
): Promise<{ status: number; data: VoiceAgentResponse | { error: string; code?: string } }> {
  const transcript = String(body.transcript || "").trim();
  const lang: VoiceLang = body.lang === "en" ? "en" : "ml";
  const ctx = body.context;

  if (!transcript || !ctx) {
    return { status: 400, data: { error: "Missing transcript or patient context." } };
  }

  // Deterministic hard red-flag guard (0 ms, never relies on LLM compliance)
  if (detectHardRedFlag(transcript)) {
    return {
      status: 200,
      data: {
        reply:
          lang === "ml"
            ? "ഇത് സുരക്ഷാ മുന്നറിയിപ്പാണ്. ഇന്ന് വ്യായാമം ഉടൻ നിർത്തി വിശ്രമിക്കുക, നിങ്ങളുടെ ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കുക."
            : "This is a safety warning. Please stop exercising right now, rest, and contact your physiotherapist.",
        action: "RED_FLAG_STOP",
        clinicalNote: `Voice red-flag reported: "${transcript.slice(0, 120)}"`,
        source: "safety_guard",
      },
    };
  }

  if (!apiKey) {
    return {
      status: 503,
      data: { error: "SARVAM_API_KEY is not configured.", code: "missing_key" },
    };
  }

  const trimmedHistory = (body.history ?? [])
    .slice(-4)
    .filter((m) => (m.role === "user" || m.role === "assistant") && m.content?.trim())
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 280) }));

  const model = "sarvam-105b-conversations";
  let res: Response;
  try {
    res = await fetchWithTimeout(
      "https://api.sarvam.ai/v2/chat/completions",
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          model,
          temperature: 0.25,
          max_tokens: 380,
          response_format: { type: "json_object" },
          messages: [
            { role: "system", content: buildSystemPrompt(ctx) },
            ...trimmedHistory,
            { role: "user", content: transcript.slice(0, 400) },
          ],
        }),
      },
      SARVAM_CHAT_TIMEOUT_MS
    );
  } catch (err) {
    if (err instanceof UpstreamTimeoutError) {
      return { status: 504, data: { error: err.message, code: "timeout" } };
    }
    throw err;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      status: res.status,
      data: {
        error: errText || `Sarvam chat failed (${res.status})`,
        code: res.status === 402 ? "insufficient_quota" : "sarvam_error",
      },
    };
  }

  let json: { choices?: Array<{ message?: { content?: string } }> };
  try {
    json = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
  } catch {
    return { status: 502, data: { error: "Invalid JSON from Sarvam chat." } };
  }
  const rawContent = json.choices?.[0]?.message?.content?.trim() ?? "";
  const parsed = parseJsonObject(rawContent);

  const fallbackPlainText =
    parsed === null && !rawContent.trimStart().startsWith("{")
      ? rawContent.replace(/[`*#]/g, "").trim()
      : "";

  let reply =
    typeof parsed?.reply === "string" && parsed.reply.trim()
      ? parsed.reply.trim()
      : fallbackPlainText;

  if (!reply) {
    reply =
      lang === "ml"
        ? "ക്ഷമിക്കണം, ഒരിക്കൽ കൂടി വ്യക്തമായി പറയാമോ?"
        : "Sorry, could you say that once more slowly?";
  }

  // Clamp reply cleanly to keep voice playback calm and concise
  if (reply.length > 260) {
    reply = reply.slice(0, 257).trimEnd() + "...";
  }

  let action: VoiceActionType = "NONE";
  if (
    typeof parsed?.action === "string" &&
    ALLOWED_ACTIONS.has(parsed.action as VoiceActionType)
  ) {
    action = parsed.action as VoiceActionType;
  }

  // Deterministic immobilization safety enforcement
  if (ctx.phase === "immobilization" && action === "START_SESSION") {
    action = "NONE";
    reply =
      lang === "ml"
        ? "നിങ്ങൾ ഇപ്പോൾ ഇമ്മൊബിലൈസേഷൻ വിശ്രമ ഘട്ടത്തിലാണ്. ഫിസിയോതെറാപ്പിസ്റ്റ് അനുമതി നൽകിയ ശേഷം മാത്രമേ വ്യായാമം തുടങ്ങാവൂ."
        : "Your case is in the immobilization rest phase. Exercises stay locked until your physiotherapist clears mobilization.";
  }

  const clinicalNote =
    typeof parsed?.clinicalNote === "string" && parsed.clinicalNote.trim()
      ? parsed.clinicalNote.trim().slice(0, 200)
      : undefined;

  return {
    status: 200,
    data: {
      reply,
      action,
      clinicalNote,
      source: "sarvam",
      model,
    },
  };
}

export async function runSarvamTts(
  body: { text: string; lang?: VoiceLang },
  apiKey: string
): Promise<{
  status: number;
  data:
    | { audioBase64: string; mimeType: string; model: string; speaker: string }
    | { error: string; code?: string };
}> {
  const text = String(body.text || "").trim().slice(0, 500);
  const lang: VoiceLang = body.lang === "en" ? "en" : "ml";
  if (!text) {
    return { status: 400, data: { error: "Missing text for TTS." } };
  }
  if (!apiKey) {
    return {
      status: 503,
      data: { error: "SARVAM_API_KEY is not configured.", code: "missing_key" },
    };
  }

  // Verified against Sarvam AI voice catalog:
  // - ml-IN is supported on bulbul:v3 (speaker: "ishita")
  // - en-IN is supported on bulbul:v4-flash (speaker: "simran_en_therapist", ₹2/1K chars)
  const isMl = lang === "ml";
  const model = isMl ? "bulbul:v3" : "bulbul:v4-flash";
  const speaker = isMl ? "ishita" : "simran_en_therapist";
  const languageCode = isMl ? "ml-IN" : "en-IN";

  let res: Response;
  try {
    res = await fetchWithTimeout(
      "https://api.sarvam.ai/text-to-speech",
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          text,
          language_code: languageCode,
          model,
          speaker,
          pace: isMl ? 0.92 : 0.96,
          speech_sample_rate: 24000,
          output_audio_codec: "mp3",
          enable_preprocessing: true,
        }),
      },
      SARVAM_CHAT_TIMEOUT_MS
    );
  } catch (err) {
    if (err instanceof UpstreamTimeoutError) {
      return { status: 504, data: { error: err.message, code: "timeout" } };
    }
    throw err;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      status: res.status,
      data: {
        error: errText || `Sarvam TTS failed (${res.status})`,
        code: res.status === 402 ? "insufficient_quota" : "sarvam_error",
      },
    };
  }

  let json: { audios?: string[] };
  try {
    json = (await res.json()) as { audios?: string[] };
  } catch {
    return { status: 502, data: { error: "Invalid JSON from Sarvam TTS." } };
  }
  const audioBase64 = json.audios?.[0];
  if (!audioBase64) {
    return { status: 502, data: { error: "Empty audio response from Sarvam TTS." } };
  }

  return {
    status: 200,
    data: {
      audioBase64,
      mimeType: "audio/mpeg",
      model,
      speaker,
    },
  };
}

export async function runSarvamStt(
  body: { audioBase64: string; mimeType?: string; lang?: VoiceLang },
  apiKey: string
): Promise<{
  status: number;
  data:
    | { transcript: string; languageCode: string | null }
    | { error: string; code?: string };
}> {
  const rawBase64 = String(body.audioBase64 || "").trim();
  const lang: VoiceLang = body.lang === "en" ? "en" : "ml";
  if (!rawBase64) {
    return { status: 400, data: { error: "Missing audio data." } };
  }
  if (!apiKey) {
    return {
      status: 503,
      data: { error: "SARVAM_API_KEY is not configured.", code: "missing_key" },
    };
  }

  // Strip optional data URL prefix if sent
  const cleanB64 = rawBase64.includes(",") ? rawBase64.split(",")[1] : rawBase64;
  let binary: string;
  try {
    binary = atob(cleanB64);
  } catch {
    return { status: 400, data: { error: "Invalid base64 audio encoding." } };
  }
  const buf = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) buf[i] = binary.charCodeAt(i);
  if (buf.length < 256) {
    return { status: 400, data: { error: "Audio clip was too short." } };
  }

  const mimeType = (body.mimeType || "audio/webm").split(";")[0];
  const ext =
    mimeType.includes("mp4") || mimeType.includes("m4a")
      ? "m4a"
      : mimeType.includes("wav")
      ? "wav"
      : mimeType.includes("ogg")
      ? "ogg"
      : "webm";

  const form = new FormData();
  form.append("model", "saaras:v4");
  form.append("mode", "transcribe");
  form.append("language_code", lang === "ml" ? "ml-IN" : "en-IN");
  form.append("keyterms", JSON.stringify(MOTIVE_KEYTERMS));
  form.append("file", new Blob([buf], { type: mimeType }), `voice.${ext}`);

  let res: Response;
  try {
    res = await fetchWithTimeout(
      "https://api.sarvam.ai/speech-to-text",
      {
        method: "POST",
        headers: {
          "api-subscription-key": apiKey,
        },
        body: form,
      },
      SARVAM_STT_TIMEOUT_MS
    );
  } catch (err) {
    if (err instanceof UpstreamTimeoutError) {
      return { status: 504, data: { error: err.message, code: "timeout" } };
    }
    throw err;
  }

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    return {
      status: res.status,
      data: {
        error: errText || `Sarvam STT failed (${res.status})`,
        code: res.status === 402 ? "insufficient_quota" : "sarvam_error",
      },
    };
  }

  let json: {
    transcript?: string;
    language_code?: string | null;
  };
  try {
    json = (await res.json()) as {
      transcript?: string;
      language_code?: string | null;
    };
  } catch {
    return { status: 502, data: { error: "Invalid JSON from Sarvam STT." } };
  }

  return {
    status: 200,
    data: {
      transcript: String(json.transcript || "").trim(),
      languageCode: json.language_code ?? null,
    },
  };
}
