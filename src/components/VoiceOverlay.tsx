import { useEffect, useState } from "react";
import { Sheet, BigButton } from "./ui";
import { IconMic, IconSpeaker } from "./Icons";
import {
  getVoiceState,
  listenOnce,
  speak,
  stopListening,
  stopSpeaking,
  subscribeVoice,
  type HelpIntent,
  type VoiceStateSnapshot,
} from "../lib/voice";
import { useApp } from "../store";
import type { Lang } from "../types";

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
 * App-wide Malayalam-first Voice Assistant Sheet.
 * Lets patients speak or tap natural Malayalam/English commands to start a
 * session, hear milestone progress, open 3D anatomy, or report pain safely.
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
  milestoneSpeech: string;
  summarySpeech: string;
  isImmobilized?: boolean;
  onStartSession: () => void;
  onOpenProgress: () => void;
  onOpenAnatomy: () => void;
}) {
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [reply, setReply] = useState("");
  const [heard, setHeard] = useState("");

  useEffect(() => {
    if (!open) {
      stopListening();
      setListening(false);
      setInterim("");
      setReply("");
      setHeard("");
    }
  }, [open]);

  const executeIntent = (intent: HelpIntent | null, transcript: string) => {
    setHeard(transcript);
    if (intent === "start_session") {
      if (isImmobilized) {
        const msg =
          lang === "ml"
            ? "നിങ്ങളുടെ കേസ് ഇപ്പോൾ ഇമ്മൊബിലൈസേഷൻ വിശ്രമ ഘട്ടത്തിലാണ്. ഫിസിയോതെറാപ്പിസ്റ്റ് അനുമതി നൽകിയ ശേഷം തുടങ്ങാം."
            : "Your case is in the immobilization rest phase. Exercises stay paused until your physiotherapist clears mobilization.";
        setReply(msg);
        speak(msg, lang);
        return;
      }
      const msg =
        lang === "ml"
          ? "ശരി, ഇന്നത്തെ വ്യായാമ സെഷൻ തുടങ്ങാം."
          : "Starting today's guided session now.";
      setReply(msg);
      speak(msg, lang);
      setTimeout(() => {
        onClose();
        onStartSession();
      }, 600);
      return;
    }

    if (intent === "milestone") {
      setReply(milestoneSpeech);
      speak(milestoneSpeech, lang);
      return;
    }

    if (intent === "progress") {
      const msg =
        lang === "ml"
          ? "നിങ്ങളുടെ പുരോഗതിയും മൈൽസ്റ്റോൺ റിപ്പോർട്ടും തുറക്കുന്നു."
          : "Opening your recovery milestones and progress charts.";
      setReply(msg);
      speak(msg, lang);
      setTimeout(() => {
        onClose();
        onOpenProgress();
      }, 650);
      return;
    }

    if (intent === "anatomy" || intent === "how_exercise") {
      const msg =
        lang === "ml"
          ? "3D അനാട്ടമി മാർഗ്ഗദർശി തുറക്കുന്നു."
          : "Opening the 3D anatomy demonstration.";
      setReply(msg);
      speak(msg, lang);
      setTimeout(() => {
        onClose();
        onOpenAnatomy();
      }, 650);
      return;
    }

    if (
      intent === "pain_knee" ||
      intent === "pain_hip" ||
      intent === "pain_ankle" ||
      intent === "pain_thigh" ||
      intent === "pain_shoulder" ||
      intent === "pain_elbow" ||
      intent === "pain_wrist" ||
      intent === "pain_sharp" ||
      intent === "pain_swelling" ||
      intent === "pain_general"
    ) {
      const msg =
        intent === "pain_sharp" || intent === "pain_swelling"
          ? lang === "ml"
            ? "കടുത്ത വേദനയോ വീക്കമോ ഉണ്ടെങ്കിൽ ഇന്ന് വ്യായാമം ചെയ്യരുത്. വിശ്രമിച്ച് ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കുക."
            : "If you have sharp pain or swelling, skip today's exercise, rest, and contact your physiotherapist."
          : lang === "ml"
          ? "വേദന രേഖപ്പെടുത്തിയിട്ടുണ്ട്. വ്യായാമം തുടങ്ങുന്നതിന് മുൻപ് വേദന സ്കെയിലിൽ അളവ് നൽകി ക്യാമറ പരിശോധനയിലൂടെ സുരക്ഷിതമായി നോക്കാം."
          : "Pain noted. Start with the pain check so Motive can keep you safe or check your form on camera.";
      setReply(msg);
      speak(msg, lang);
      return;
    }

    if (intent === "repeat") {
      setReply(summarySpeech);
      speak(summarySpeech, lang);
      return;
    }

    const fallback =
      lang === "ml"
        ? "താഴെയുള്ള ഏതെങ്കിലും ഓപ്ഷൻ അമർത്തുകയോ 'വ്യായാമം തുടങ്ങാം', 'എന്റെ ലക്ഷ്യം', 'വേദനയുണ്ട്' എന്ന് പറയുകയോ ചെയ്യാം."
        : "Try saying 'Start session', 'My milestone', 'Show 3D anatomy', or 'I have pain', or tap a quick command below.";
    setReply(fallback);
    speak(fallback, lang);
  };

  const triggerListen = () => {
    setReply("");
    setHeard("");
    setInterim("");
    setListening(true);
    listenOnce(
      (intent, tx) => {
        setListening(false);
        setInterim("");
        executeIntent(intent, tx);
      },
      lang,
      (partial) => setInterim(partial)
    );
  };

  const quickPhrases: { label: string; intent: HelpIntent }[] =
    lang === "ml"
      ? [
          { label: "ഇന്നത്തെ വ്യായാമം തുടങ്ങാം", intent: "start_session" },
          { label: "എന്റെ ആഴ്ച ലക്ഷ്യം പറയൂ", intent: "milestone" },
          { label: "3D ശരീരഘടന കാണിക്കൂ", intent: "anatomy" },
          { label: "പുരോഗതി & റിപ്പോർട്ട്", intent: "progress" },
          { label: "എനിക്ക് വേദനയുണ്ട്", intent: "pain_general" },
        ]
      : [
          { label: "Start today's session", intent: "start_session" },
          { label: "Read my milestone status", intent: "milestone" },
          { label: "Show 3D anatomy guide", intent: "anatomy" },
          { label: "Open progress & PDF", intent: "progress" },
          { label: "I am feeling pain", intent: "pain_general" },
        ];

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={lang === "ml" ? "മലയാളം ശബ്ദ സഹായി" : "Voice Assistant"}
      lang={lang}
    >
      <div className="space-y-4">
        <p className="text-sm leading-relaxed text-slate">
          {lang === "ml"
            ? "മലയാളത്തിലോ ഇംഗ്ലീഷിലോ സംസാരിക്കൂ. വ്യായാമം തുടങ്ങാനും ആഴ്ച ലക്ഷ്യം കേൾക്കാനും വേദന അറിയിക്കാനും സഹായിക്കാം."
            : "Speak in Malayalam or English to start exercises, hear your weekly milestone, open 3D anatomy, or report pain."}
        </p>

        <button
          type="button"
          onClick={listening ? () => stopListening() : triggerListen}
          className={`flex w-full items-center justify-center gap-3 rounded-2xl border-2 py-4 text-base font-bold transition ${
            listening
              ? "border-crimson bg-crimsonSoft text-crimson"
              : "border-moss bg-moss text-white shadow-card hover:bg-mossDark"
          }`}
        >
          <span
            className={`flex h-9 w-9 items-center justify-center rounded-full ${
              listening ? "animate-pulse bg-crimson text-white" : "bg-white/15 text-white"
            }`}
          >
            <IconMic size={18} />
          </span>
          <span>
            {listening
              ? lang === "ml"
                ? "കേൾക്കുന്നു… നിർത്താൻ അമർത്തുക"
                : "Listening… tap to stop"
              : lang === "ml"
              ? "സംസാരിക്കാൻ അമർത്തുക"
              : "Tap to speak"}
          </span>
        </button>

        {(interim || heard) && (
          <div className="rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink">
            <span className="text-xs font-semibold text-slate">
              {lang === "ml" ? "കേട്ടത്: " : "Heard: "}
            </span>
            <span className="font-semibold">{interim || heard}</span>
          </div>
        )}

        {reply && (
          <div className="rounded-2xl border border-moss/25 bg-mossSoft p-4 text-sm font-medium leading-relaxed text-ink">
            {reply}
          </div>
        )}

        <div className="space-y-2">
          <p className="text-xs font-bold uppercase tracking-wider text-slate">
            {lang === "ml" ? "വേഗം ചോദിക്കാം" : "Quick voice commands"}
          </p>
          <div className="flex flex-wrap gap-2">
            {quickPhrases.map((q) => (
              <button
                key={q.intent}
                type="button"
                onClick={() => executeIntent(q.intent, q.label)}
                className="rounded-xl border border-line bg-white px-3 py-2 text-xs font-semibold text-ink transition hover:border-moss hover:text-moss"
              >
                {q.label}
              </button>
            ))}
          </div>
        </div>

        <BigButton
          variant="ghost"
          onClick={() => speak(summarySpeech, lang)}
        >
          <IconSpeaker size={16} />
          <span>
            {lang === "ml" ? "ഇന്നത്തെ സംഗ്രഹം കേൾക്കുക" : "Read today's summary aloud"}
          </span>
        </BigButton>
      </div>
    </Sheet>
  );
}
