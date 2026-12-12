import { useEffect, useState } from "react";
import { Sheet, BigButton, t } from "./ui";
import { IconCamera, IconMic, IconShield, IconSpeaker } from "./Icons";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import {
  listenOnce,
  speak,
  stopListening,
  triagePainReport,
  type HelpIntent,
  type PainSite,
  type PainTriageResult,
} from "../lib/voice";
import type { Exercise, Lang } from "../types";

/**
 * Mid-exercise Voice & Safety Help Sheet.
 *
 * Three clear clinical branches + live Malayalam/English speech input:
 *   app  - "How do I use the app?"
 *   move - "How do I do this exercise?" (spoken step-by-step)
 *   body - "I feel pain" -> Clinical Pain Triage comparing pain location against
 *          the active red muscle zone, recommending real-time Camera Form Check
 *          or immediate safe rest while logging the note for the physiotherapist.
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
  const [branch, setBranch] = useState<"menu" | "app" | "move" | "body" | "triage" | "heard">("menu");
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState("");
  const [heard, setHeard] = useState("");
  const [triageSite, setTriageSite] = useState<PainSite | null>(null);
  const [triage, setTriage] = useState<PainTriageResult | null>(null);

  useEffect(() => {
    if (!open) {
      stopListening();
      setListening(false);
      setInterim("");
      setBranch("menu");
      setHeard("");
      setTriageSite(null);
      setTriage(null);
    }
  }, [open]);

  const reset = () => {
    stopListening();
    setListening(false);
    setBranch("menu");
    setHeard("");
    setInterim("");
    setTriageSite(null);
    setTriage(null);
    onClose();
  };

  const runTriage = (site: PainSite) => {
    const result = triagePainReport(site, exercise);
    setTriageSite(site);
    setTriage(result);
    setBranch("triage");
    speak(`${result.title[lang]}. ${result.recommendation[lang]}`, lang);
  };

  const handleIntent = (intent: HelpIntent | null, transcript: string) => {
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
    if (intent === "pain_general") {
      setBranch("body");
      speak(
        lang === "ml"
          ? "എവിടെയാണ് വേദന എന്ന് പറയൂ അല്ലെങ്കിൽ താഴെ തിരഞ്ഞെടുക്കൂ."
          : "Tell me or tap where you feel the pain.",
        lang
      );
      return;
    }
    if (intent === "check_camera" && onCheckCamera) {
      speak(
        lang === "ml"
          ? "ശരി, നിങ്ങളുടെ ചലനം ക്യാമറയിലൂടെ തത്സമയം പരിശോധിക്കാം."
          : "Opening camera mode now to check your movement in real time.",
        lang
      );
      onCheckCamera("Patient requested voice-triggered camera form check.");
      return;
    }
    if (intent === "how_exercise") {
      setBranch("move");
      speak(`${exercise.setup[lang]}. ${exercise.cues[lang].join(". ")}`, lang);
      return;
    }
    if (intent === "how_app") {
      setBranch("app");
      return;
    }
    if (intent === "stop") {
      onStop();
      return;
    }
    setBranch("heard");
  };

  const startVoiceListen = () => {
    setListening(true);
    setInterim("");
    listenOnce(
      (i, tx) => {
        setListening(false);
        setInterim("");
        handleIntent(i, tx);
      },
      lang,
      (partial) => setInterim(partial)
    );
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

  return (
    <Sheet open={open} onClose={reset} lang={lang}>
      {branch === "menu" && (
        <div className="space-y-3">
          <h2 className="text-2xl font-bold text-ink">{t("helpTitle", lang)}</h2>

          <button
            type="button"
            onClick={listening ? () => stopListening() : startVoiceListen}
            className={`flex w-full items-center justify-center gap-3 rounded-2xl border-2 py-4 text-base font-bold transition ${
              listening
                ? "border-crimson bg-crimsonSoft text-crimson"
                : "border-moss bg-moss text-white shadow-card"
            }`}
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-full ${
                listening ? "animate-pulse bg-crimson text-white" : "bg-white/15 text-white"
              }`}
            >
              <IconMic size={16} />
            </span>
            <span>
              {listening
                ? interim || (lang === "ml" ? "കേൾക്കുന്നു… പറയൂ" : "Listening… speak now")
                : lang === "ml"
                ? "മലയാളത്തിൽ സംസാരിക്കുക (വേദന / സംശയം)"
                : "Speak your question or where it hurts"}
            </span>
          </button>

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
              onClick={() => speak(`${exercise.setup[lang]}. ${exercise.cues[lang].join(". ")}`, lang)}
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
            onClick={startVoiceListen}
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-moss/40 py-3 text-sm font-semibold text-moss"
          >
            <IconMic size={15} />
            <span>
              {listening
                ? lang === "ml"
                  ? "കേൾക്കുന്നു…"
                  : "Listening…"
                : lang === "ml"
                ? "ശബ്ദത്തിൽ പറയുക"
                : "Speak location"}
            </span>
          </button>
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
            onClick={() => speak(`${triage.title[lang]}. ${triage.recommendation[lang]}`, lang)}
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

      {branch === "heard" && (
        <div className="space-y-4">
          <h2 className="text-xl font-bold text-ink">
            {lang === "ml" ? "ഇത് കേട്ടു:" : "I heard:"}
          </h2>
          <p className="rounded-xl border border-line bg-white p-3.5 text-sm font-medium text-ink">
            {heard || (lang === "ml" ? "ശബ്ദം വ്യക്തമായില്ല" : "No speech captured")}
          </p>
          <p className="text-sm text-slate">
            {lang === "ml"
              ? "മനസ്സിലായില്ല. വീണ്ടും പറയുകയോ താഴെയുള്ള ബട്ടണുകൾ ഉപയോഗിക്കുകയോ ചെയ്യാം."
              : "Try speaking again or choose a quick option from the menu."}
          </p>
          <div className="grid grid-cols-2 gap-2.5">
            <BigButton onClick={startVoiceListen}>
              {lang === "ml" ? "വീണ്ടും പറയുക" : "Try again"}
            </BigButton>
            <BigButton variant="ghost" onClick={() => setBranch("menu")}>
              {lang === "ml" ? "തിരികെ" : "Back"}
            </BigButton>
          </div>
        </div>
      )}
    </Sheet>
  );
}
