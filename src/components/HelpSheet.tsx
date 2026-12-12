import { useState } from "react";
import { Sheet, BigButton, t } from "./ui";
import { IconSpeaker } from "./Icons";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import { listenOnce, speak, type HelpIntent } from "../lib/voice";
import type { Exercise, Lang } from "../types";

/**
 * The help button. Three branches, because those are the three things a
 * patient actually needs mid-exercise:
 *   app  - "what do I press"
 *   move - "how do I do this"
 *   body - "this hurts"
 *
 * Voice is a shortcut into the same three branches, not a chatbot.
 */
export function HelpSheet({
  open,
  onClose,
  exercise,
  lang,
  onStop,
  onPain,
}: {
  open: boolean;
  onClose: () => void;
  exercise: Exercise;
  lang: Lang;
  onStop: () => void;
  onPain: (where: string) => void;
}) {
  const [branch, setBranch] = useState<"menu" | "app" | "move" | "body" | "heard">("menu");
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");

  const reset = () => {
    setBranch("menu");
    setHeard("");
    onClose();
  };

  const handleIntent = (intent: HelpIntent | null, transcript: string) => {
    setHeard(transcript);
    if (intent === "pain_knee" || intent === "pain_hip" || intent === "pain_ankle") {
      setBranch("body");
    } else if (intent === "how_exercise") setBranch("move");
    else if (intent === "how_app") setBranch("app");
    else if (intent === "stop") onStop();
    else setBranch("heard");
  };

  return (
    <Sheet open={open} onClose={reset} lang={lang}>
      {branch === "menu" && (
        <div className="space-y-3">
          <h2 className="text-2xl font-bold">{t("helpTitle", lang)}</h2>
          <BigButton variant="ghost" onClick={() => setBranch("app")}>
            {t("helpApp", lang)}
          </BigButton>
          <BigButton variant="ghost" onClick={() => setBranch("move")}>
            {t("helpExercise", lang)}
          </BigButton>
          <BigButton variant="danger" onClick={() => setBranch("body")}>
            {t("helpBody", lang)}
          </BigButton>

          <button
            type="button"
            onClick={() => {
              setListening(true);
              listenOnce((i, tx) => {
                setListening(false);
                handleIntent(i, tx);
              });
            }}
            className="mt-2 flex w-full items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-moss/40 py-4 text-lg font-semibold text-moss"
          >
            <span className={`inline-block h-3 w-3 rounded-full ${listening ? "animate-pulse bg-clay" : "bg-moss"}`} />
            {listening ? "കേൾക്കുന്നു…" : lang === "ml" ? "സംസാരിക്കുക" : "Speak"}
          </button>
        </div>
      )}

      {branch === "app" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">{t("helpApp", lang)}</h2>
          <ol className="list-decimal space-y-3 pl-6 text-lg leading-relaxed">
            <li>ഫോൺ നേരെ നിർത്തി, നിങ്ങളുടെ മുഴുവൻ കാൽ ഫ്രെയിമിൽ വരുന്നു എന്ന് ഉറപ്പാക്കുക.</li>
            <li>“തുടങ്ങാം” അമർത്തുക.</li>
            <li>ചലനം കാണിച്ചു തരുന്നത് പോലെ വ്യായാമം ചെയ്യുക. തവണ എണ്ണം സ്വയം കൂടും.</li>
            <li>വേദന ഉണ്ടെങ്കിൽ എപ്പോൾ വേണമെങ്കിലും “സഹായം” അമർത്താം.</li>
          </ol>
          <button
            type="button"
            onClick={() =>
              speak(
                "ഫോൺ നേരെ നിർത്തുക. തുടങ്ങാം അമർത്തുക. ചലനം കാണിച്ചു തരുന്നത് പോലെ ചെയ്യുക.",
                lang
              )
            }
            className="inline-flex items-center gap-1.5 text-base font-semibold text-moss underline"
          >
            <IconSpeaker size={16} />
            <span>{lang === "ml" ? "കേൾക്കുക" : "Listen"}</span>
          </button>
        </div>
      )}

      {branch === "move" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">{exercise.name[lang]}</h2>
          <p className="text-lg leading-relaxed">{exercise.setup[lang]}</p>
          <ul className="space-y-2">
            {exercise.cues[lang].map((c, i) => (
              <li key={i} className="flex gap-3 text-lg">
                <span className="font-bold text-moss">{i + 1}.</span>
                <span>{c}</span>
              </li>
            ))}
          </ul>
          <p className="rounded-2xl bg-clay/10 p-4 text-base text-clay">{exercise.safety[lang]}</p>
          <button
            type="button"
            onClick={() => speak(`${exercise.setup[lang]} ${exercise.cues[lang].join(". ")}`, lang)}
            className="inline-flex items-center gap-1.5 text-base font-semibold text-moss underline"
          >
            <IconSpeaker size={16} />
            <span>{lang === "ml" ? "കേൾക്കുക" : "Listen"}</span>
          </button>
        </div>
      )}

      {branch === "body" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">{t("helpBody", lang)}</h2>
          <p className="text-lg">{lang === "ml" ? "എവിടെയാണ് ബുദ്ധിമുട്ട്?" : "Where is it?"}</p>
          <div className="grid grid-cols-2 gap-3">
            {(EXERCISE_ANATOMY[exercise.id].limb === "arm"
              ? [
                  ["shoulder", lang === "ml" ? "തോൾ" : "Shoulder"],
                  ["elbow", lang === "ml" ? "കൈമുട്ട്" : "Elbow"],
                  ["forearm", lang === "ml" ? "കൈത്തണ്ട" : "Forearm"],
                  ["wrist", lang === "ml" ? "മണിബന്ധം" : "Wrist"],
                ]
              : [
                  ["knee", lang === "ml" ? "മുട്ട്" : "Knee"],
                  ["hip", lang === "ml" ? "ഇടുപ്പ്" : "Hip"],
                  ["thigh", lang === "ml" ? "തുട" : "Thigh"],
                  ["ankle", lang === "ml" ? "കണങ്കാൽ" : "Ankle"],
                ]
            ).map(([key, label]) => (
              <BigButton key={key} variant="ghost" onClick={() => onPain(key)}>
                {label}
              </BigButton>
            ))}
          </div>
          <p className="rounded-2xl bg-amber/10 p-4 text-base text-amber">
            {t("helpRecorded", lang)}
          </p>
        </div>
      )}

      {branch === "heard" && (
        <div className="space-y-4">
          <h2 className="text-2xl font-bold">
            {lang === "ml" ? "ഇത് കേട്ടു:" : "I heard:"}
          </h2>
          <p className="rounded-xl border border-line bg-white p-4 text-base text-ink">{heard || "-"}</p>
          <p className="text-base text-ink/60">
            {lang === "ml"
              ? "മനസ്സിലായില്ല. താഴെയുള്ള ബട്ടണുകൾ ഉപയോഗിക്കാം."
              : "Not sure about that. Use the buttons instead."}
          </p>
          <BigButton variant="ghost" onClick={() => setBranch("menu")}>
            {lang === "ml" ? "തിരികെ" : "Back"}
          </BigButton>
        </div>
      )}
    </Sheet>
  );
}
