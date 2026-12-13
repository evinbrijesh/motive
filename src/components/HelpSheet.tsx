import { useEffect, useRef, useState } from "react";
import { Sheet, BigButton, t } from "./ui";
import { IconCamera, IconMic, IconShield, IconSpeaker } from "./Icons";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import {
  listenOnce,
  speak,
  speakSarvam,
  startSarvamAudioCapture,
  stopListening,
  triagePainReport,
  type HelpIntent,
  type PainSite,
  type PainTriageResult,
  type SarvamCaptureHandle,
} from "../lib/voice";
import {
  askVoiceAgent,
  buildPatientVoiceContext,
  type PatientVoiceContext,
  type VoiceAgentReply,
} from "../lib/voiceAgent";
import { useApp } from "../store";
import type { Exercise, Lang } from "../types";

/**
 * Mid-exercise Voice & Safety Help Sheet.
 *
 * Combines instant deterministic pain-site triage with Sarvam AI clinical Q&A
 * grounded in the active exercise's working red-zone muscles, target ROM, and
 * orthopaedic precautions.
 */
export function HelpSheet({
  open,
  onClose,
  exercise,
  lang,
  onStop,
  onPain,
  onCheckCamera,
}: {
  open: boolean;
  onClose: () => void;
  exercise: Exercise;
  lang: Lang;
  onStop: () => void;
  onPain: (where: string, note?: string) => void;
  onCheckCamera?: (note?: string) => void;
}) {
  const patient = useApp((s) => s.patient);
  const plan = useApp((s) => s.plan);

  const [branch, setBranch] = useState<
    "menu" | "app" | "move" | "body" | "triage" | "agent"
  >("menu");
  const [recordingMode, setRecordingMode] = useState<"idle" | "sarvam" | "browser">("idle");
  const [interim, setInterim] = useState("");
  const [heard, setHeard] = useState("");
  const [questionText, setQuestionText] = useState("");
  const [thinking, setThinking] = useState(false);
  const [agentReply, setAgentReply] = useState<VoiceAgentReply | null>(null);
  const [listenError, setListenError] = useState("");
  const [triageSite, setTriageSite] = useState<PainSite | null>(null);
  const [triage, setTriage] = useState<PainTriageResult | null>(null);

  const captureRef = useRef<SarvamCaptureHandle | null>(null);
  const sttFallbackOnlyRef = useRef(false);

  useEffect(() => {
    if (!open) {
      captureRef.current?.cancel();
      captureRef.current = null;
      stopListening();
      setRecordingMode("idle");
      setInterim("");
      setBranch("menu");
      setHeard("");
      setQuestionText("");
      setThinking(false);
      setAgentReply(null);
      setListenError("");
      setTriageSite(null);
      setTriage(null);
    }
  }, [open]);

  const reset = () => {
    captureRef.current?.cancel();
    captureRef.current = null;
    stopListening();
    setRecordingMode("idle");
    setBranch("menu");
    setHeard("");
    setQuestionText("");
    setInterim("");
    setThinking(false);
    setAgentReply(null);
    setListenError("");
    setTriageSite(null);
    setTriage(null);
    onClose();
  };

  const runTriage = (site: PainSite) => {
    const result = triagePainReport(site, exercise);
    setTriageSite(site);
    setTriage(result);
    setBranch("triage");
    void speakSarvam(`${result.title[lang]}. ${result.recommendation[lang]}`, lang);
  };

  const runMidExerciseAgent = async (transcript: string) => {
    const clean = transcript.trim();
    if (!clean) return;

    setHeard(clean);
    setQuestionText("");
    setBranch("agent");
    setThinking(true);
    setAgentReply(null);

    let ctx: PatientVoiceContext;
    if (patient) {
      const built = await buildPatientVoiceContext({
        patient,
        plan,
        lang,
        currentScreen: "session",
        activeExercise: exercise,
      });
      ctx = built.ctx;
    } else {
      const anatomy = EXERCISE_ANATOMY[exercise.id];
      ctx = {
        lang,
        currentScreen: "session",
        phase: "mobilization",
        condition: "Post-fracture rehab",
        affectedSide: "right",
        currentWeek: 1,
        todayDone: false,
        sessions14d: 0,
        romGainDeg: 0,
        planExercises: [exercise.name[lang]],
        activeExercise: {
          id: exercise.id,
          name: exercise.name[lang],
          targetAngle: exercise.angle.targetAngle,
          expectedMuscles: anatomy.activeSummary[lang],
          precaution: anatomy.clinical.precaution[lang],
          setup: exercise.setup[lang],
        },
      };
    }

    const res = await askVoiceAgent({
      transcript: clean,
      ctx,
      activeExercise: exercise,
    });
    setThinking(false);
    setAgentReply(res);
    void speakSarvam(res.reply, lang);
  };

  const formatSpeechError = (code?: string) => {
    if (!code || code === "no-speech" || code === "aborted") return "";
    if (code === "unsupported") {
      return lang === "ml"
        ? "ഈ ബ്രൗസറിൽ വോയ്‌സ് ഇൻപുട്ട് ലഭ്യമല്ല — താഴെയുള്ള ഓപ്ഷൻ അമർത്തുകയോ ടൈപ്പ് ചെയ്യുകയോ ചെയ്യുക."
        : "Voice input isn't supported in this browser — tap an option or type below.";
    }
    return lang === "ml"
      ? "വോയ്‌സ് ഇൻപുട്ടിന് ഇന്റർനെറ്റോ മൈക്രോഫോൺ അനുമതിയോ ആവശ്യമാണ് — താഴെയുള്ള ബട്ടണുകൾ ഉപയോഗിക്കാം."
      : "Voice input needs internet or mic permission — use the buttons or type below.";
  };

  const handleIntent = (intent: HelpIntent | null, transcript: string, error?: string) => {
    setHeard(transcript);
    if (intent === "pain_knee") return runTriage("knee");
    if (intent === "pain_hip") return runTriage("hip");
    if (intent === "pain_ankle") return runTriage("ankle");
    if (intent === "pain_thigh") return runTriage("thigh");
    if (intent === "pain_shoulder") return runTriage("shoulder");
    if (intent === "pain_elbow") return runTriage("elbow");
    if (intent === "pain_wrist") return runTriage("wrist");
    if (intent === "pain_sharp") return runTriage("sharp");
    if (intent === "pain_swelling") return runTriage("swelling");
    if (intent === "check_camera" && onCheckCamera) {
      void speakSarvam(
        lang === "ml"
          ? "ശരി, നിങ്ങളുടെ ചലനം ക്യാമറയിലൂടെ തത്സമയം പരിശോധിക്കാം."
          : "Opening camera mode now to check your movement in real time.",
        lang
      );
      onCheckCamera("Patient requested voice-triggered camera form check.");
      return;
    }
    if (intent === "stop") {
      onStop();
      return;
    }
    if (transcript.trim()) {
      void runMidExerciseAgent(transcript);
      return;
    }
    const errMsg = formatSpeechError(error);
    if (errMsg) setListenError(errMsg);
  };

  const startBrowserListen = () => {
    setRecordingMode("browser");
    setInterim("");
    setListenError("");
    listenOnce(
      (i, tx, err) => {
        setRecordingMode("idle");
        setInterim("");
        handleIntent(i, tx, err);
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
    setListenError("");
    const out = await handle.stopAndTranscribe();
    setThinking(false);

    if (out.transcript) {
      void runMidExerciseAgent(out.transcript);
      return;
    }
    if (out.error === "missing_key" || out.error === "quota") {
      sttFallbackOnlyRef.current = true;
      setListenError(
        lang === "ml"
          ? "ബ്രൗസർ വോയ്‌സിലേക്ക് മാറി — ഒരിക്കൽ കൂടി മൈക്ക് അമർത്തൂ."
          : "Switched to browser voice — tap the mic once more."
      );
      return;
    }
    setListenError(
      lang === "ml"
        ? "വ്യക്തമായി കേട്ടില്ല. ഒരിക്കൽ കൂടി പറയുകയോ താഴെ ടൈപ്പ് ചെയ്യുകയോ ചെയ്യൂ."
        : "Couldn't hear clearly. Try again or type below."
    );
  };

  const startVoiceListen = async () => {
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

    setListenError("");
    const started = await startSarvamAudioCapture(lang, () => {
      void finishSarvamCapture();
    });
    if ("error" in started) {
      if (started.error === "mic_denied") {
        setListenError(formatSpeechError("not-allowed"));
        return;
      }
      startBrowserListen();
      return;
    }

    captureRef.current = started;
    setRecordingMode("sarvam");
  };

  const bodyOptions: [PainSite, string][] =
    EXERCISE_ANATOMY[exercise.id].limb === "arm"
      ? [
          ["shoulder", lang === "ml" ? "തോൾ" : "Shoulder"],
          ["elbow", lang === "ml" ? "കൈമുട്ട്" : "Elbow"],
          ["forearm", lang === "ml" ? "കൈത്തണ്ട" : "Forearm"],
          ["wrist", lang === "ml" ? "മണിബന്ധം" : "Wrist"],
          ["sharp", lang === "ml" ? "കടുത്ത / കുത്തുന്ന വേദന" : "Sharp pain"],
          ["swelling", lang === "ml" ? "വീക്കം / ചുവപ്പ്" : "Swelling"],
        ]
      : [
          ["knee", lang === "ml" ? "മുട്ട്" : "Knee"],
          ["hip", lang === "ml" ? "ഇടുപ്പ്" : "Hip"],
          ["thigh", lang === "ml" ? "തുട (പേശി)" : "Thigh muscle"],
          ["ankle", lang === "ml" ? "കണങ്കാൽ / കാൽ" : "Ankle / Calf"],
          ["sharp", lang === "ml" ? "കടുത്ത / കുത്തുന്ന വേദന" : "Sharp pain"],
          ["swelling", lang === "ml" ? "വീക്കം / നീര്" : "Swelling"],
        ];

  const isListening = recordingMode !== "idle";

  return (
    <Sheet open={open} onClose={reset} lang={lang}>
      {branch === "menu" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl font-bold text-ink">{t("helpTitle", lang)}</h2>
            <span className="rounded-full bg-mossSoft px-2 py-0.5 text-[10px] font-bold text-moss">
              Sarvam AI
            </span>
          </div>

          <button
            type="button"
            onClick={() => void startVoiceListen()}
            disabled={thinking}
            className={`flex w-full items-center justify-center gap-3 rounded-2xl border-2 py-4 text-base font-bold transition disabled:opacity-60 ${
              isListening
                ? "border-crimson bg-crimson text-white shadow-card"
                : "border-moss bg-moss text-white shadow-card"
            }`}
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                isListening ? "animate-pulse bg-white text-crimson" : "bg-white/15 text-white"
              }`}
            >
              <IconMic size={16} />
            </span>
            <span>
              {recordingMode === "sarvam"
                ? lang === "ml"
                  ? "സംസാരിച്ചു കഴിഞ്ഞു — അയയ്ക്കാൻ അമർത്തൂ"
                  : "Recording… tap to send"
                : recordingMode === "browser"
                ? interim || (lang === "ml" ? "കേൾക്കുന്നു… പറയൂ" : "Listening… speak now")
                : thinking
                ? lang === "ml"
                  ? "പരിശോധിക്കുന്നു…"
                  : "Checking…"
                : lang === "ml"
                ? "മലയാളത്തിൽ സംസാരിക്കുക (വേദന / സംശയം)"
                : "Speak your question or where it hurts"}
            </span>
          </button>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void runMidExerciseAgent(questionText);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={questionText}
              onChange={(e) => setQuestionText(e.target.value)}
              placeholder={
                lang === "ml"
                  ? "അല്ലെങ്കിൽ സംശയം ടൈപ്പ് ചെയ്യൂ…"
                  : "Or type a question about this exercise…"
              }
              className="min-w-0 flex-1 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm text-ink placeholder:text-slate/70 focus:border-moss focus:outline-none"
            />
            <button
              type="submit"
              disabled={thinking || !questionText.trim()}
              className="shrink-0 rounded-xl bg-ink px-3.5 py-2.5 text-xs font-bold text-white disabled:opacity-40"
            >
              {lang === "ml" ? "ചോദിക്കൂ" : "Ask"}
            </button>
          </form>

          {listenError && (
            <p
              role="alert"
              className="rounded-xl border border-amber/30 bg-amberSoft px-3.5 py-2.5 text-xs font-semibold text-amber"
            >
              {listenError}
            </p>
          )}

          <BigButton variant="danger" onClick={() => setBranch("body")}>
            {t("helpBody", lang)}
          </BigButton>
          <BigButton variant="ghost" onClick={() => setBranch("move")}>
            {t("helpExercise", lang)}
          </BigButton>
          <BigButton variant="ghost" onClick={() => setBranch("app")}>
            {t("helpApp", lang)}
          </BigButton>
        </div>
      )}

      {branch === "app" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-ink">{t("helpApp", lang)}</h2>
          <ol className="list-decimal space-y-2.5 pl-5 text-base leading-relaxed text-ink">
            {lang === "ml" ? (
              <>
                <li>ഫോൺ നേരെ നിർത്തി, വ്യായാമം ചെയ്യുന്ന ഭാഗം ഫ്രെയിമിൽ വരുന്നു എന്ന് ഉറപ്പാക്കുക.</li>
                <li>“തയ്യാറാണ്” അമർത്തുക. ക്യാമറ ബുദ്ധിമുട്ടാണെങ്കിൽ “മാനുവൽ” ഉപയോഗിക്കാം.</li>
                <li>3D ചലനം കാണിക്കുന്നത് പോലെ പതുക്കെ ചെയ്യുക. തവണ എണ്ണം സ്വയം കൂടും.</li>
                <li>വേദന തോന്നിയാൽ “വേദന?” അമർത്തി മലയാളത്തിൽ പറയൂ.</li>
              </>
            ) : (
              <>
                <li>Prop your phone so the exercising limb stays inside the frame.</li>
                <li>Tap "Yes, I'm ready" for Camera mode, or "Ready (Manual)" anytime.</li>
                <li>Match the calm 3D pace; reps and joint range are tracked automatically.</li>
                <li>Tap "Pain?" anytime to speak where it hurts for instant safety guidance.</li>
              </>
            )}
          </ol>
          <button
            type="button"
            onClick={() =>
              speak(
                lang === "ml"
                  ? "ഫോൺ നേരെ നിർത്തുക. തയ്യാറാണ് അമർത്തുക. 3D ചലനം പോലെ പതുക്കെ ചെയ്യുക. വേദന ഉണ്ടെങ്കിൽ സഹായം അമർത്തി പറയൂ."
                  : "Prop your phone cleanly, tap ready, match the slow 3D pace, and tap Pain anytime to speak where it hurts.",
                lang
              )
            }
            className="inline-flex items-center gap-1.5 text-sm font-bold text-moss underline"
          >
            <IconSpeaker size={16} />
            <span>{lang === "ml" ? "കേൾക്കുക" : "Listen"}</span>
          </button>
          <BigButton variant="ghost" onClick={() => setBranch("menu")}>
            {lang === "ml" ? "തിരികെ" : "Back"}
          </BigButton>
        </div>
      )}

      {branch === "move" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-ink">{exercise.name[lang]}</h2>
          <p className="text-base leading-relaxed text-slate">{exercise.setup[lang]}</p>
          <ul className="space-y-2">
            {exercise.cues[lang].map((c, i) => (
              <li key={i} className="flex gap-3 text-base text-ink">
                <span className="font-bold text-moss">{i + 1}.</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
          <p className="rounded-2xl bg-crimsonSoft p-3.5 text-sm font-medium text-crimson">
            {exercise.safety[lang]}
          </p>
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() =>
                void speakSarvam(`${exercise.setup[lang]}. ${exercise.cues[lang].join(". ")}`, lang)
              }
              className="inline-flex items-center gap-1.5 text-sm font-bold text-moss underline"
            >
              <IconSpeaker size={16} />
              <span>{lang === "ml" ? "കേൾക്കുക" : "Listen"}</span>
            </button>
            <button
              type="button"
              onClick={() => setBranch("menu")}
              className="text-sm font-semibold text-slate underline"
            >
              {lang === "ml" ? "തിരികെ" : "Back"}
            </button>
          </div>
        </div>
      )}

      {branch === "body" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold text-ink">{t("helpBody", lang)}</h2>
          <p className="text-base text-slate">
            {lang === "ml"
              ? "എവിടെയാണ് വേദന അല്ലെങ്കിൽ ബുദ്ധിമുട്ട്? തിരഞ്ഞെടുക്കൂ അല്ലെങ്കിൽ പറയൂ:"
              : "Where does it hurt? Tap below or speak:"}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            {bodyOptions.map(([key, label]) => (
              <BigButton
                key={key}
                variant={key === "sharp" || key === "swelling" ? "danger" : "ghost"}
                onClick={() => runTriage(key)}
              >
                {label}
              </BigButton>
            ))}
          </div>
          <button
            type="button"
            onClick={() => void startVoiceListen()}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-moss/40 py-3 text-sm font-semibold text-moss"
          >
            <IconMic size={15} />
            <span>
              {recordingMode === "sarvam"
                ? lang === "ml"
                  ? "അയയ്ക്കാൻ അമർത്തൂ"
                  : "Tap to send voice"
                : isListening
                ? lang === "ml"
                  ? "കേൾക്കുന്നു…"
                  : "Listening…"
                : lang === "ml"
                ? "ശബ്ദത്തിൽ പറയുക"
                : "Speak location"}
            </span>
          </button>
          {listenError && (
            <p
              role="alert"
              className="rounded-xl border border-amber/30 bg-amberSoft px-3.5 py-2.5 text-xs font-semibold text-amber"
            >
              {listenError}
            </p>
          )}
        </div>
      )}

      {branch === "triage" && triage && triageSite && (
        <div className="space-y-4">
          <div
            className={`flex items-start gap-3 rounded-2xl border p-4 ${
              triage.severity === "red_flag"
                ? "border-crimson/35 bg-crimsonSoft text-crimson"
                : triage.severity === "expected_ache"
                ? "border-moss/30 bg-mossSoft text-moss"
                : "border-amber/35 bg-amberSoft text-amber"
            }`}
          >
            <IconShield size={20} className="mt-0.5 shrink-0" />
            <div className="space-y-1">
              <h2 className="text-base font-extrabold">{triage.title[lang]}</h2>
              <p className="text-sm leading-relaxed text-ink">{triage.recommendation[lang]}</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() =>
              void speakSarvam(`${triage.title[lang]}. ${triage.recommendation[lang]}`, lang)
            }
            className="inline-flex items-center gap-1.5 text-sm font-bold text-moss underline"
          >
            <IconSpeaker size={16} />
            <span>{lang === "ml" ? "വീണ്ടും കേൾക്കുക" : "Replay advice"}</span>
          </button>

          <div className="space-y-2.5">
            {triage.suggestCameraCheck && onCheckCamera && (
              <BigButton
                onClick={() => {
                  const note = triage.logNote;
                  reset();
                  onCheckCamera(note);
                }}
              >
                <IconCamera size={17} />
                <span>
                  {lang === "ml"
                    ? "ക്യാമറയിലൂടെ ശരിയായ രീതി പരിശോധിക്കാം"
                    : "Check my form live on Camera"}
                </span>
              </BigButton>
            )}

            <BigButton
              variant={triage.severity === "red_flag" ? "danger" : "dark"}
              onClick={() => {
                const note = triage.logNote;
                const site = triageSite;
                reset();
                onPain(site, note);
              }}
            >
              {lang === "ml"
                ? "ഇപ്പോൾ നിർത്തി റിപ്പോർട്ടിൽ രേഖപ്പെടുത്തുക"
                : "Stop safely & log for physiotherapist"}
            </BigButton>

            {triage.severity !== "red_flag" && (
              <BigButton variant="ghost" onClick={reset}>
                {lang === "ml" ? "തുടരാം (വേദന കുറവാണ്)" : "Continue carefully"}
              </BigButton>
            )}
          </div>
        </div>
      )}

      {branch === "agent" && (
        <div className="space-y-4">
          <div className="rounded-xl border border-line bg-white px-3.5 py-2.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate">
              {lang === "ml" ? "നിങ്ങളുടെ ചോദ്യം" : "You asked"}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-ink">{heard}</p>
          </div>

          {thinking ? (
            <div className="flex items-center gap-2.5 rounded-2xl border border-line bg-paper p-4 text-sm font-semibold text-slate">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-moss" />
              <span>
                {lang === "ml"
                  ? "വ്യായാമ വിവരങ്ങൾ പരിശോധിച്ച് മറുപടി നൽകുന്നു…"
                  : "Checking exercise safety & preparing answer…"}
              </span>
            </div>
          ) : (
            agentReply && (
              <>
                <div
                  className={`flex items-start gap-3 rounded-2xl border p-4 ${
                    agentReply.action === "RED_FLAG_STOP"
                      ? "border-crimson/35 bg-crimsonSoft text-crimson"
                      : "border-moss/30 bg-mossSoft text-moss"
                  }`}
                >
                  <IconShield size={20} className="mt-0.5 shrink-0" />
                  <div className="space-y-1.5">
                    <p className="text-[10px] font-extrabold uppercase tracking-wider">
                      {agentReply.source === "sarvam"
                        ? "Sarvam AI · Motive"
                        : agentReply.source === "safety_guard"
                        ? lang === "ml"
                          ? "സുരക്ഷാ മുന്നറിയിപ്പ്"
                          : "Safety Guard"
                        : lang === "ml"
                        ? "ഓഫ്‌ലൈൻ മാർഗ്ഗദർശി"
                        : "Offline Guide"}
                    </p>
                    <p className="text-sm font-medium leading-relaxed text-ink">
                      {agentReply.reply}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => void speakSarvam(agentReply.reply, lang)}
                  className="inline-flex items-center gap-1.5 text-sm font-bold text-moss underline"
                >
                  <IconSpeaker size={16} />
                  <span>{lang === "ml" ? "വീണ്ടും കേൾക്കുക" : "Replay answer"}</span>
                </button>

                <div className="space-y-2.5">
                  {agentReply.action === "OPEN_CAMERA_CHECK" && onCheckCamera && (
                    <BigButton
                      onClick={() => {
                        const note =
                          agentReply.clinicalNote ||
                          `Voice Q&A camera check during ${exercise.name.en}`;
                        reset();
                        onCheckCamera(note);
                      }}
                    >
                      <IconCamera size={17} />
                      <span>
                        {lang === "ml"
                          ? "ക്യാമറയിലൂടെ ശരിയായ രീതി പരിശോധിക്കാം"
                          : "Check my form live on Camera"}
                      </span>
                    </BigButton>
                  )}

                  {(agentReply.action === "RED_FLAG_STOP" ||
                    agentReply.action === "PAUSE_OR_STOP" ||
                    agentReply.action === "LOG_PAIN_NOTE") && (
                    <BigButton
                      variant={agentReply.action === "RED_FLAG_STOP" ? "danger" : "dark"}
                      onClick={() => {
                        const note =
                          agentReply.clinicalNote ||
                          `Patient asked during ${exercise.name.en}: "${heard.slice(0, 100)}"`;
                        reset();
                        onPain("voice_report", note);
                      }}
                    >
                      {lang === "ml"
                        ? "ഇപ്പോൾ നിർത്തി റിപ്പോർട്ടിൽ രേഖപ്പെടുത്തുക"
                        : "Stop safely & log for physiotherapist"}
                    </BigButton>
                  )}

                  <div className="grid grid-cols-2 gap-2.5">
                    <BigButton variant="ghost" onClick={() => setBranch("menu")}>
                      {lang === "ml" ? "മറ്റൊരു ചോദ്യം" : "Ask another"}
                    </BigButton>
                    {agentReply.action !== "RED_FLAG_STOP" && (
                      <BigButton onClick={reset}>
                        {lang === "ml" ? "വ്യായാമം തുടരാം" : "Resume"}
                      </BigButton>
                    )}
                  </div>
                </div>
              </>
            )
          )}
        </div>
      )}
    </Sheet>
  );
}
