import { useEffect, useRef, useState } from "react";
import { Sheet } from "./ui";
import { IconMic, IconPhone, IconShield, IconSpeaker } from "./Icons";
import {
  getVoiceState,
  listenOnce,
  speakSarvam,
  startSarvamAudioCapture,
  stopListening,
  stopSpeaking,
  subscribeVoice,
  type SarvamCaptureHandle,
  type VoiceStateSnapshot,
} from "../lib/voice";
import {
  askVoiceAgent,
  buildPatientVoiceContext,
  openFamilyWhatsAppUpdate,
  playLatestFamilyVoice,
  type PatientVoiceContext,
  type VoiceActionType,
  type VoiceHistoryTurn,
} from "../lib/voiceAgent";
import { useApp } from "../store";
import type { Lang } from "../types";

interface ChatMessage {
  id: number;
  role: "user" | "assistant";
  text: string;
  action?: VoiceActionType;
  source?: "sarvam" | "safety_guard" | "local_fallback";
}

/**
 * Global unobtrusive caption bar shown whenever Motive speaks or listens.
 * Guarantees clear Malayalam/English guidance even in noisy rooms or on devices
 * lacking a local ml-IN TTS voice engine.
 */
export function VoiceCaptionBar() {
  const [vs, setVs] = useState<VoiceStateSnapshot>(getVoiceState);
  const voiceEnabled = useApp((s) => s.voiceEnabled);
  const toggleVoice = useApp((s) => s.toggleVoice);

  useEffect(() => subscribeVoice(setVs), []);

  const visible = vs.speaking || vs.listening;
  if (!visible) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 top-3 z-50 mx-auto max-w-[440px] px-4"
    >
      <div className="pointer-events-auto flex items-center gap-2.5 rounded-2xl border border-white/15 bg-studio/95 px-3.5 py-2.5 text-white shadow-float backdrop-blur-md">
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-xl ${
            vs.listening ? "bg-crimson text-white animate-pulse" : "bg-moss text-white"
          }`}
        >
          {vs.listening ? <IconMic size={14} /> : <IconSpeaker size={14} />}
        </span>

        <div className="min-w-0 flex-1">
          <p className="text-[10px] font-bold uppercase tracking-wider text-white/65">
            {vs.listening
              ? vs.lang === "ml"
                ? "കേൾക്കുന്നു…"
                : "Listening…"
              : vs.lang === "ml"
              ? "മോട്ടീവ് ശബ്ദ സഹായി"
              : "Motive voice"}
          </p>
          <p className="line-clamp-2 text-xs font-medium leading-snug text-white">
            {vs.listening
              ? vs.interim ||
                (vs.lang === "ml"
                  ? "മലയാളത്തിലോ ഇംഗ്ലീഷിലോ സംസാരിക്കൂ…"
                  : "Speak in Malayalam or English…")
              : vs.text}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (vs.listening) stopListening();
            else stopSpeaking();
          }}
          className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/20"
        >
          {vs.lang === "ml" ? "നിർത്തുക" : "Stop"}
        </button>

        {!vs.listening && voiceEnabled && (
          <button
            type="button"
            onClick={toggleVoice}
            className="shrink-0 rounded-lg border border-white/15 px-2 py-1 text-[11px] font-medium text-white/75 hover:text-white"
            title={vs.lang === "ml" ? "ശബ്ദം ഓഫാക്കുക" : "Mute voice"}
          >
            {vs.lang === "ml" ? "മ്യൂട്ട്" : "Mute"}
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Conversational Malayalam-first Clinical Voice Companion powered by Sarvam AI
 * (`saaras:v4` STT -> `sarvam-105b-conversations` -> `bulbul:v3` / `bulbul:v4-flash` TTS),
 * with deterministic red-flag safety guards and seamless offline/browser fallback.
 */
export function VoiceAssistantSheet({
  open,
  onClose,
  lang,
  milestoneSpeech,
  summarySpeech,
  isImmobilized,
  onStartSession,
  onOpenProgress,
  onOpenAnatomy,
}: {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  milestoneSpeech?: string;
  summarySpeech?: string;
  isImmobilized?: boolean;
  onStartSession?: () => void;
  onOpenProgress?: () => void;
  onOpenAnatomy?: () => void;
}) {
  const patient = useApp((s) => s.patient);
  const plan = useApp((s) => s.plan);
  const screen = useApp((s) => s.screen);
  const setScreen = useApp((s) => s.setScreen);
  const openAnatomy = useApp((s) => s.openAnatomy);
  const startSessionAt = useApp((s) => s.startSessionAt);

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [textInput, setTextInput] = useState("");
  const [recordingMode, setRecordingMode] = useState<"idle" | "sarvam" | "browser">("idle");
  const [interim, setInterim] = useState("");
  const [thinking, setThinking] = useState(false);
  const [statusNote, setStatusNote] = useState("");
  const [ctx, setCtx] = useState<PatientVoiceContext | null>(null);
  const [redFlagActive, setRedFlagActive] = useState(false);

  const captureRef = useRef<SarvamCaptureHandle | null>(null);
  const actionTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const listEndRef = useRef<HTMLDivElement | null>(null);
  const msgIdRef = useRef(1);
  const sttFallbackOnlyRef = useRef(false);

  const clearPendingAction = () => {
    if (actionTimerRef.current) {
      clearTimeout(actionTimerRef.current);
      actionTimerRef.current = null;
    }
  };

  // Isolate chat & red-flag state cleanly across case switches or sign-outs
  useEffect(() => {
    clearPendingAction();
    setMessages([]);
    setTextInput("");
    setStatusNote("");
    setCtx(null);
    setRedFlagActive(false);
  }, [patient?.id]);

  useEffect(() => {
    if (!open) {
      clearPendingAction();
      captureRef.current?.cancel();
      captureRef.current = null;
      stopListening();
      setRecordingMode("idle");
      setInterim("");
      setThinking(false);
      setStatusNote("");
      return;
    }

    if (!patient) return;
    let alive = true;
    void buildPatientVoiceContext({
      patient,
      plan,
      lang,
      currentScreen: screen,
    }).then(({ ctx: built }) => {
      if (alive) setCtx(built);
    });
    return () => {
      alive = false;
    };
  }, [open, patient, plan, lang, screen]);

  useEffect(() => () => clearPendingAction(), []);

  useEffect(() => {
    listEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, thinking]);

  const scheduleNav = (fn: () => void) => {
    clearPendingAction();
    actionTimerRef.current = setTimeout(() => {
      actionTimerRef.current = null;
      onClose();
      fn();
    }, 900);
  };

  const executeAgentAction = (action: VoiceActionType, activeCtx: PatientVoiceContext | null) => {
    if (action === "RED_FLAG_STOP") {
      clearPendingAction();
      setRedFlagActive(true);
      return;
    }
    if (action === "START_SESSION" || action === "OPEN_CAMERA_CHECK") {
      if (isImmobilized || patient?.phase === "immobilization") return;
      scheduleNav(() => {
        if (onStartSession) onStartSession();
        else startSessionAt();
      });
      return;
    }
    if (action === "OPEN_PROGRESS") {
      scheduleNav(() => {
        if (onOpenProgress) onOpenProgress();
        else setScreen("progress");
      });
      return;
    }
    if (action === "OPEN_ANATOMY" || action === "SET_SLOW_DEMO") {
      scheduleNav(() => {
        if (onOpenAnatomy) onOpenAnatomy();
        else openAnatomy(plan?.items[0]?.exerciseId);
      });
      return;
    }
    if (action === "OPEN_THERAPIST") {
      scheduleNav(() => setScreen("therapist"));
      return;
    }
    if (action === "PLAY_FAMILY_VOICE") {
      void playLatestFamilyVoice(patient?.id).then((played) => {
        if (!played) {
          setStatusNote(
            lang === "ml"
              ? "കുടുംബത്തിന്റെ ശബ്ദ സന്ദേശം ഇതുവരെ റെക്കോർഡ് ചെയ്തിട്ടില്ല."
              : "No family voice note saved yet."
          );
        }
      });
      return;
    }
    if (action === "SHARE_WHATSAPP" && patient && activeCtx) {
      openFamilyWhatsAppUpdate(patient, activeCtx);
    }
  };

  const sendToAgent = async (userText: string) => {
    const clean = userText.trim();
    if (!clean || thinking) return;

    setStatusNote("");
    setTextInput("");
    const userMsg: ChatMessage = {
      id: msgIdRef.current++,
      role: "user",
      text: clean,
    };
    const nextHistory: VoiceHistoryTurn[] = [...messages, userMsg]
      .slice(-6)
      .map((m) => ({ role: m.role, content: m.text }));
    setMessages((prev) => [...prev, userMsg]);
    setThinking(true);

    let activeCtx = ctx;
    if (!activeCtx && patient) {
      const built = await buildPatientVoiceContext({
        patient,
        plan,
        lang,
        currentScreen: screen,
      });
      activeCtx = built.ctx;
      setCtx(built.ctx);
    }

    const fallbackCtx: PatientVoiceContext = activeCtx ?? {
      lang,
      currentScreen: screen,
      phase: isImmobilized ? "immobilization" : "mobilization",
      condition: patient?.condition ?? "Post-fracture recovery",
      affectedSide: patient?.affectedSide ?? "right",
      currentWeek: plan?.activeWeek ?? 1,
      todayDone: false,
      sessions14d: 0,
      romGainDeg: 0,
      planExercises: [],
    };

    const res = await askVoiceAgent({
      transcript: clean,
      ctx: fallbackCtx,
      history: nextHistory.slice(0, -1),
    });

    setThinking(false);
    const botMsg: ChatMessage = {
      id: msgIdRef.current++,
      role: "assistant",
      text: res.reply,
      action: res.action,
      source: res.source,
    };
    setMessages((prev) => [...prev, botMsg]);

    if (res.quotaExhausted) {
      setStatusNote(
        lang === "ml"
          ? "Sarvam ക്രെഡിറ്റ് കഴിഞ്ഞതിനാൽ ലോക്കൽ ഓഫ്‌ലൈൻ സഹായി പ്രവർത്തിക്കുന്നു."
          : "Sarvam quota reached — switched seamlessly to local offline voice guidance."
      );
    }

    void speakSarvam(res.reply, lang);
    executeAgentAction(res.action, fallbackCtx);
  };

  const startBrowserListen = () => {
    setStatusNote("");
    setInterim("");
    setRecordingMode("browser");
    listenOnce(
      (_intent, tx, err) => {
        setRecordingMode("idle");
        setInterim("");
        if (tx.trim()) {
          void sendToAgent(tx);
          return;
        }
        if (err && err !== "aborted") {
          setStatusNote(
            lang === "ml"
              ? "ശബ്ദം പിടിക്കാൻ കഴിഞ്ഞില്ല — താഴെ ടൈപ്പ് ചെയ്യുകയോ ഒരു ഓപ്ഷൻ അമർത്തുകയോ ചെയ്യാം."
              : "Could not capture speech — type below or tap a quick prompt."
          );
        }
      },
      lang,
      (partial) => setInterim(partial)
    );
  };

  const finishSarvamCapture = async () => {
    const handle = captureRef.current;
    captureRef.current = null;
    setRecordingMode("idle");
    if (!handle) return;

    setThinking(true);
    setStatusNote(
      lang === "ml"
        ? "മലയാളം ശബ്ദം വായിക്കുന്നു…"
        : "Transcribing your voice…"
    );
    const out = await handle.stopAndTranscribe();
    setThinking(false);

    if (out.transcript) {
      setStatusNote("");
      void sendToAgent(out.transcript);
      return;
    }

    if (out.error === "missing_key" || out.error === "quota") {
      sttFallbackOnlyRef.current = true;
      setStatusNote(
        lang === "ml"
          ? "ബ്രൗസർ വോയ്‌സ് ഉപയോഗിക്കാം — ഒരിക്കൽ കൂടി മൈക്ക് അമർത്തൂ."
          : "Using browser voice recognition — tap the mic once more."
      );
      return;
    }

    setStatusNote(
      lang === "ml"
        ? "വ്യക്തമായി കേട്ടില്ല. ഒരിക്കൽ കൂടി അടുത്ത് നിന്ന് പറയുകയോ ടൈപ്പ് ചെയ്യുകയോ ചെയ്യൂ."
        : "I couldn't hear clearly. Speak a little closer or type below."
    );
  };

  const handleMicTap = async () => {
    if (thinking) return;
    if (recordingMode === "sarvam") {
      await finishSarvamCapture();
      return;
    }
    if (recordingMode === "browser") {
      stopListening();
      setRecordingMode("idle");
      return;
    }

    if (
      sttFallbackOnlyRef.current ||
      (typeof navigator !== "undefined" && !navigator.onLine)
    ) {
      startBrowserListen();
      return;
    }

    setStatusNote("");
    const started = await startSarvamAudioCapture(lang, () => {
      void finishSarvamCapture();
    });
    if ("error" in started) {
      if (started.error === "mic_denied") {
        setStatusNote(
          lang === "ml"
            ? "മൈക്രോഫോൺ അനുമതി ആവശ്യമാണ് — താഴെ ടൈപ്പ് ചെയ്യുകയോ ബട്ടൺ അമർത്തുകയോ ചെയ്യാം."
            : "Microphone permission is needed — you can type or tap a quick prompt below."
        );
        return;
      }
      startBrowserListen();
      return;
    }

    captureRef.current = started;
    setRecordingMode("sarvam");
  };

  const quickPrompts: string[] =
    lang === "ml"
      ? [
          "എന്റെ പുരോഗതി മെച്ചപ്പെടുന്നുണ്ടോ?",
          "ഇന്നത്തെ വ്യായാമം തുടങ്ങാം",
          "മുട്ടിൽ ചെറിയ വലിച്ചിൽ ഉണ്ട്, ഇതു സാധാരണമാണോ?",
          "കുടുംബത്തിന്റെ ശബ്ദ സന്ദേശം കേൾപ്പിക്കൂ",
          "മകന് WhatsApp-ൽ അപ്ഡേറ്റ് അയക്കൂ",
        ]
      : [
          "Am I actually improving?",
          "Start today's session",
          "I feel mild stiffness in my thigh, is that okay?",
          "Play my family voice note",
          "Send a WhatsApp update to family",
        ];

  const cleanTherapistPhone = patient?.therapistPhone?.replace(/[^\d+]/g, "") ?? "";

  return (
    <Sheet open={open} onClose={onClose} lang={lang}>
      <div className="space-y-3.5">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl font-extrabold text-ink">
                {lang === "ml" ? "മോട്ടീവ് ശബ്ദ സഹായി" : "Motive Voice Companion"}
              </h2>
              <span className="rounded-full bg-mossSoft px-2 py-0.5 text-[10px] font-bold text-moss">
                Sarvam AI
              </span>
            </div>
            <p className="mt-0.5 text-xs text-slate">
              {lang === "ml"
                ? "മലയാളത്തിൽ സ്വാഭാവികമായി ചോദിക്കാം — വേദന, പുരോഗതി, വ്യായാമം."
                : "Ask naturally in Malayalam or English about pain, exercises, or recovery."}
            </p>
          </div>
          {(milestoneSpeech || summarySpeech) && (
            <button
              type="button"
              onClick={() =>
                void speakSarvam(milestoneSpeech || summarySpeech || "", lang)
              }
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-line bg-white px-2.5 py-1.5 text-[11px] font-bold text-moss"
            >
              <IconSpeaker size={13} />
              <span>{lang === "ml" ? "സംഗ്രഹം" : "Summary"}</span>
            </button>
          )}
        </div>

        {/* Red-flag urgent banner if triggered */}
        {redFlagActive && (
          <div className="rounded-2xl border border-crimson/35 bg-crimsonSoft p-3.5 text-crimson">
            <div className="flex items-start gap-2.5">
              <IconShield size={18} className="mt-0.5 shrink-0" />
              <div className="space-y-2 text-xs">
                <p className="font-extrabold">
                  {lang === "ml"
                    ? "സുരക്ഷാ മുന്നറിയിപ്പ്: ഇന്ന് വ്യായാമം നിർത്തി വിശ്രമിക്കുക"
                    : "Safety alert: Stop exercising today and rest"}
                </p>
                {cleanTherapistPhone ? (
                  <a
                    href={`tel:${cleanTherapistPhone}`}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-crimson px-3 py-2 text-xs font-bold text-white"
                  >
                    <IconPhone size={13} />
                    <span>
                      {lang === "ml"
                        ? "ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കുക"
                        : "Call Physiotherapist"}
                    </span>
                  </a>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      clearPendingAction();
                      onClose();
                      setScreen("therapist");
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-crimson/35 bg-white px-3 py-2 text-xs font-bold text-crimson"
                  >
                    <span>
                      {lang === "ml"
                        ? "ഫിസിയോ നമ്പർ ചേർക്കുക"
                        : "Add physiotherapist phone"}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Conversation history */}
        {messages.length > 0 && (
          <div className="max-h-56 space-y-2.5 overflow-y-auto rounded-2xl border border-line bg-paper/70 p-3">
            {messages.map((m) => (
              <div
                key={m.id}
                className={`flex flex-col ${
                  m.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === "user"
                      ? "bg-ink text-white"
                      : m.action === "RED_FLAG_STOP"
                      ? "border border-crimson/35 bg-crimsonSoft font-semibold text-crimson"
                      : "border border-moss/25 bg-white font-medium text-ink"
                  }`}
                >
                  <p>{m.text}</p>
                  {m.role === "assistant" && (
                    <div className="mt-1.5 flex items-center justify-between gap-3 border-t border-line/70 pt-1.5 text-[10px]">
                      <span className="font-semibold text-slate">
                        {m.source === "sarvam"
                          ? "Sarvam AI"
                          : m.source === "safety_guard"
                          ? lang === "ml"
                            ? "സുരക്ഷാ സംരക്ഷണം"
                            : "Clinical Safety Guard"
                          : lang === "ml"
                          ? "ഓഫ്‌ലൈൻ സഹായി"
                          : "Offline Guide"}
                      </span>
                      <button
                        type="button"
                        onClick={() => void speakSarvam(m.text, lang)}
                        className="inline-flex items-center gap-1 font-bold text-moss"
                      >
                        <IconSpeaker size={11} />
                        <span>{lang === "ml" ? "കേൾക്കുക" : "Replay"}</span>
                      </button>
                    </div>
                  )}
                </div>
              </div>
            ))}
            {thinking && (
              <div className="inline-flex items-center gap-2 rounded-2xl border border-line bg-white px-3.5 py-2 text-xs font-semibold text-slate">
                <span className="h-2 w-2 animate-pulse rounded-full bg-moss" />
                <span>
                  {lang === "ml" ? "മറുപടി തയ്യാറാക്കുന്നു…" : "Thinking…"}
                </span>
              </div>
            )}
            <div ref={listEndRef} />
          </div>
        )}

        {/* Primary Speak / Send Voice button */}
        <button
          type="button"
          onClick={() => void handleMicTap()}
          disabled={thinking}
          className={`flex w-full items-center justify-center gap-3 rounded-2xl border-2 py-4 text-base font-bold transition disabled:opacity-60 ${
            recordingMode !== "idle"
              ? "border-crimson bg-crimson text-white shadow-card"
              : "border-moss bg-moss text-white shadow-card"
          }`}
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full ${
              recordingMode !== "idle"
                ? "animate-pulse bg-white text-crimson"
                : "bg-white/15 text-white"
            }`}
          >
            <IconMic size={18} />
          </span>
          <span>
            {recordingMode === "sarvam"
              ? lang === "ml"
                ? "സംസാരിച്ചു കഴിഞ്ഞു — അയയ്ക്കാൻ അമർത്തൂ"
                : "Recording… tap to send voice"
              : recordingMode === "browser"
              ? interim || (lang === "ml" ? "കേൾക്കുന്നു… പറയൂ" : "Listening… speak now")
              : lang === "ml"
              ? "മലയാളത്തിൽ സംസാരിക്കാൻ അമർത്തൂ"
              : "Tap to speak in Malayalam or English"}
          </span>
        </button>

        {/* Cancel recording shortcut when active */}
        {recordingMode === "sarvam" && (
          <button
            type="button"
            onClick={() => {
              captureRef.current?.cancel();
              captureRef.current = null;
              setRecordingMode("idle");
            }}
            className="w-full text-center text-xs font-semibold text-slate underline"
          >
            {lang === "ml" ? "റദ്ദാക്കുക" : "Cancel recording"}
          </button>
        )}

        {/* Typed Malayalam / Manglish / English fallback bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void sendToAgent(textInput);
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            placeholder={
              lang === "ml"
                ? "അല്ലെങ്കിൽ ഇവിടെ ടൈപ്പ് ചെയ്യൂ…"
                : "Or type in Malayalam, Manglish, or English…"
            }
            className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-slate/70 focus:border-moss focus:outline-none"
          />
          <button
            type="submit"
            disabled={thinking || !textInput.trim()}
            className="shrink-0 rounded-xl bg-ink px-4 py-2.5 text-xs font-bold text-white disabled:opacity-40"
          >
            {lang === "ml" ? "ചോദിക്കൂ" : "Ask"}
          </button>
        </form>

        {statusNote && (
          <p className="rounded-xl border border-amber/30 bg-amberSoft px-3 py-2 text-xs font-semibold text-amber">
            {statusNote}
          </p>
        )}

        {/* Quick tap prompts */}
        <div className="space-y-1.5">
          <p className="text-[11px] font-bold uppercase tracking-wider text-slate">
            {lang === "ml" ? "ഒറ്റ ടാപ്പിൽ ചോദിക്കാം" : "Quick questions"}
          </p>
          <div className="flex flex-wrap gap-1.5">
            {quickPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                disabled={thinking}
                onClick={() => void sendToAgent(prompt)}
                className="rounded-xl border border-line bg-white px-3 py-2 text-left text-xs font-semibold text-ink transition hover:border-moss/40 hover:bg-mossSoft/40 disabled:opacity-50"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}

export interface VoiceCompanionOverrides {
  milestoneSpeech?: string;
  summarySpeech?: string;
  onStartSession?: () => void;
  onOpenProgress?: () => void;
  onOpenAnatomy?: () => void;
}

let companionOverrides: VoiceCompanionOverrides | null = null;
let companionOpenListener: ((open: boolean) => void) | null = null;
let companionOverrideListener: ((o: VoiceCompanionOverrides | null) => void) | null = null;

export function setVoiceCompanionOverrides(next: VoiceCompanionOverrides | null): void {
  companionOverrides = next;
  companionOverrideListener?.(next);
}

export function openVoiceCompanion(): void {
  companionOpenListener?.(true);
}

/**
 * Floating 1-tap Malayalam Voice Companion button mounted across main screens
 * (Home, 3D Anatomy, Progress, Therapist, Summary). Hidden during active camera
 * sessions because HelpSheet already handles mid-exercise voice safely.
 */
export function GlobalVoiceAssistant() {
  const screen = useApp((s) => s.screen);
  const lang = useApp((s) => s.lang);
  const patient = useApp((s) => s.patient);
  const [open, setOpen] = useState(false);
  const [overrides, setOverrides] = useState<VoiceCompanionOverrides | null>(
    () => companionOverrides
  );

  useEffect(() => {
    companionOpenListener = setOpen;
    companionOverrideListener = setOverrides;
    setOverrides(companionOverrides);
    return () => {
      if (companionOpenListener === setOpen) companionOpenListener = null;
      if (companionOverrideListener === setOverrides) companionOverrideListener = null;
    };
  }, []);

  const allowed =
    Boolean(patient) &&
    (screen === "home" ||
      screen === "anatomy" ||
      screen === "progress" ||
      screen === "therapist" ||
      screen === "summary");

  if (!allowed) return null;

  const bottomOffset = screen === "summary" ? "bottom-5" : "bottom-[84px]";

  return (
    <>
      <div
        className={`pointer-events-none fixed inset-x-0 ${bottomOffset} z-30 mx-auto flex max-w-[440px] justify-end px-4`}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label={
            lang === "ml"
              ? "മോട്ടീവ് മലയാളം ശബ്ദ സഹായി തുറക്കുക"
              : "Open Motive Malayalam Voice Companion"
          }
          className="pointer-events-auto flex items-center gap-2 rounded-full border border-white/25 bg-moss px-4 py-3 text-xs font-extrabold text-white shadow-float transition hover:bg-moss/95 active:scale-95"
        >
          <IconMic size={16} />
          <span>{lang === "ml" ? "ചോദിക്കൂ" : "Ask Motive"}</span>
        </button>
      </div>

      <VoiceAssistantSheet
        open={open}
        onClose={() => setOpen(false)}
        lang={lang}
        milestoneSpeech={overrides?.milestoneSpeech}
        summarySpeech={overrides?.summarySpeech}
        isImmobilized={patient?.phase === "immobilization"}
        onStartSession={overrides?.onStartSession}
        onOpenProgress={overrides?.onOpenProgress}
        onOpenAnatomy={overrides?.onOpenAnatomy}
      />
    </>
  );
}
