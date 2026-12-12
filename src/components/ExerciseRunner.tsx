import { useCallback, useEffect, useRef, useState } from "react";
import { CameraStage, type StageState } from "./CameraStage";
import { Demo3D } from "./Demo3D";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import { BigButton, t } from "./ui";
import { IconCamera, IconHand, IconMic, IconShield, IconSpeaker } from "./Icons";
import { HelpSheet } from "./HelpSheet";
import { RepCounter } from "../lib/repEngine";
import { smooth } from "../lib/angles";
import { speak, stopSpeaking } from "../lib/voice";
import { S } from "../data/strings";
import type { Exercise, ExerciseLog, Lang } from "../types";

export function ExerciseRunner({
  exercise,
  reps,
  sets,
  lang,
  stepIndex = 0,
  totalSteps = 1,
  onDone,
}: {
  exercise: Exercise;
  reps: number;
  sets: number;
  lang: Lang;
  stepIndex?: number;
  totalSteps?: number;
  onDone: (log: ExerciseLog, stopped: boolean) => void;
}) {
  const target = reps * sets;
  const counterRef = useRef(new RepCounter(exercise.angle));
  const smoothRef = useRef<number | null>(null);
  const lastTsRef = useRef(0);

  const [count, setCount] = useState(0);
  const [angle, setAngle] = useState(0);
  const [cue, setCue] = useState<string | null>(null);
  const [overLimit, setOverLimit] = useState(false);
  const [help, setHelp] = useState(false);
  const [seen, setSeen] = useState(false);
  const [mode, setMode] = useState<"intro" | "countdown" | "camera" | "manual">("intro");
  const [nextMode, setNextMode] = useState<"camera" | "manual">("camera");
  const [countdownVal, setCountdownVal] = useState(3);
  const [manualReps, setManualReps] = useState(0);
  const [manualPrompt, setManualPrompt] = useState<string>(
    lang === "ml" ? "പതുക്കെ തുടങ്ങാം" : "Move slowly with the 3D pace"
  );
  const finished = useRef(false);

  const anatomy = EXERCISE_ANATOMY[exercise.id];

  // Dictate full setup and ask if patient is ready during the 3D preview
  useEffect(() => {
    if (mode !== "intro") return;
    speak(
      lang === "ml"
        ? `${exercise.name.ml}. 3D ചലനം ശ്രദ്ധിക്കൂ. ${exercise.setup.ml}. തുടങ്ങാൻ തയ്യാറാണോ?`
        : `${exercise.name.en}. Watch the 3D movement first. ${exercise.setup.en}. Are you ready to begin?`,
      lang
    );
    return () => stopSpeaking();
  }, [exercise.id, exercise.name, exercise.setup, lang, mode]);

  // Spoken 3-2-1 countdown before start
  useEffect(() => {
    if (mode !== "countdown") return;
    setCountdownVal(3);
    speak(lang === "ml" ? "തയ്യാറാകൂ. മൂന്ന്" : "Get ready. Three", lang);

    const t1 = setTimeout(() => {
      setCountdownVal(2);
      speak(lang === "ml" ? "രണ്ട്" : "Two", lang);
    }, 1000);
    const t2 = setTimeout(() => {
      setCountdownVal(1);
      speak(lang === "ml" ? "ഒന്ന്" : "One", lang);
    }, 2000);
    const t3 = setTimeout(() => {
      speak(
        lang === "ml" ? "പതുക്കെ തുടങ്ങാം" : "Start slowly",
        lang
      );
      setMode(nextMode);
    }, 3000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [mode, nextMode, lang]);

  // Guided voice pace prompt during manual mode
  useEffect(() => {
    if (mode !== "manual") return;
    const cues = exercise.cues[lang];
    let idx = 0;
    setManualPrompt(cues[0] ?? (lang === "ml" ? "പതുക്കെ ഉയർത്തുക" : "Lift slowly"));
    const id = setInterval(() => {
      idx = (idx + 1) % cues.length;
      const line = cues[idx];
      setManualPrompt(line);
      speak(line, lang);
    }, 4000);
    return () => clearInterval(id);
  }, [mode, exercise.cues, lang]);

  const buildLog = useCallback(
    (stopped: boolean): ExerciseLog => {
      const c = counterRef.current;
      if (mode === "manual") {
        return {
          exerciseId: exercise.id,
          plannedReps: target,
          completedReps: manualReps,
          targetReps: target,
          peakAngle: exercise.angle.targetAngle,
          quality: manualReps > 0 ? 1 : 0,
          skipped: stopped && manualReps === 0,
          reps: Array.from({ length: manualReps }, (_, i) => ({
            index: i + 1,
            peakAngle: exercise.angle.targetAngle,
            reachedTarget: true,
            durationMs: 0,
          })),
        };
      }
      return {
        exerciseId: exercise.id,
        plannedReps: target,
        completedReps: c.total,
        targetReps: target,
        peakAngle: c.peakAngle,
        quality: c.quality,
        skipped: stopped && c.total === 0,
        reps: c.results,
      };
    },
    [exercise.id, target, mode, manualReps, exercise.angle.targetAngle]
  );

  const finish = useCallback(
    (stopped: boolean) => {
      if (finished.current) return;
      finished.current = true;
      speak(
        stopped
          ? lang === "ml"
            ? "നിൽക്കാം, വിശ്രമിക്കുക."
            : "Stop and rest."
          : lang === "ml"
          ? "നന്നായി ചെയ്തു. ഈ വ്യായാമം പൂർത്തിയായി, ഇപ്പോൾ നിർത്താം."
          : "Well done. Exercise complete, please stop and rest.",
        lang
      );
      onDone(buildLog(stopped), stopped);
    },
    [buildLog, onDone, lang]
  );

  const onFrame = useCallback(
    (s: StageState) => {
      const now = performance.now();
      const dt = lastTsRef.current ? now - lastTsRef.current : 16;
      lastTsRef.current = now;
      if (!s.ok) {
        setCue(S.iCantSee[lang]);
        return;
      }
      const v = smoothRef.current === null ? s.value : smooth(smoothRef.current, s.value);
      smoothRef.current = v;
      setAngle(Math.round(v));
      if (!seen) setSeen(true);

      const u = counterRef.current.update(v, Date.now(), dt);
      setCount(u.reps);
      setOverLimit(u.overLimit);

      if (u.cue) {
        setCue(S[u.cue][lang]);
        speak(S[u.cue][lang], lang, u.cue);
      }
      if (u.reps >= target) finish(false);
    },
    [lang, seen, target, finish]
  );

  const beginCountdown = (targetMode: "camera" | "manual") => {
    setNextMode(targetMode);
    setMode("countdown");
  };

  // STAGE 1: Full 3D Demonstration + "Are you ready?" confirmation
  if (mode === "intro") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between bg-studio px-4 pb-6 pt-4 text-white">
        <div className="space-y-3.5">
          {/* Segmented Exercise Progress */}
          <div className="flex gap-1.5" aria-hidden="true">
            {Array.from({ length: totalSteps }, (_, i) => (
              <div
                key={i}
                className={`h-1 flex-1 rounded-full ${
                  i < stepIndex
                    ? "bg-emerald-400"
                    : i === stepIndex
                    ? "bg-white"
                    : "bg-white/20"
                }`}
              />
            ))}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-white/75 tabular-nums">
              {stepIndex + 1} / {totalSteps} · {sets} × {reps} {t("rep", lang)}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  speak(`${exercise.name[lang]}. ${exercise.setup[lang]}`, lang)
                }
                aria-label={lang === "ml" ? "നിർദ്ദേശം കേൾക്കുക" : "Replay instructions"}
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/10 text-white"
              >
                <IconSpeaker size={16} />
              </button>
              <button
                type="button"
                onClick={() => setHelp(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white"
              >
                <IconMic size={13} />
                <span>{t("help", lang)}</span>
              </button>
            </div>
          </div>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-white">
              {exercise.name[lang]}
            </h1>
            <p className="mt-1 text-xs leading-relaxed text-white/75">
              {exercise.setup[lang]}
            </p>
          </div>

          <Demo3D exercise={exercise} height={330} lang={lang} />

          <div className="flex items-start gap-2.5 rounded-xl border border-white/12 bg-white/[0.06] px-3.5 py-3 text-xs text-white/85">
            <IconShield size={15} className="mt-0.5 shrink-0 text-amber-300" />
            <p className="leading-snug">{anatomy.clinical.precaution[lang]}</p>
          </div>
        </div>

        {/* Ready Gate */}
        <div className="mt-4 space-y-2.5">
          <p className="text-center text-sm font-bold text-white">
            {t("readyQuestion", lang)}
          </p>

          <button
            type="button"
            onClick={() => beginCountdown("camera")}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-[15px] font-bold text-ink transition hover:bg-paper active:scale-[0.99]"
          >
            <IconCamera size={18} className="text-moss" />
            <span>
              {lang === "ml"
                ? "തയ്യാറാണ്, ക്യാമറ തുടങ്ങുക"
                : "Yes, I'm ready (Camera)"}
            </span>
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => beginCountdown("manual")}
              className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-3 text-xs font-semibold text-white hover:bg-white/15"
            >
              <IconHand size={15} />
              <span>{lang === "ml" ? "തയ്യാറാണ് (മാനുവൽ)" : "Ready (Manual)"}</span>
            </button>
            <button
              type="button"
              onClick={() => finish(true)}
              className="rounded-xl border border-white/12 bg-white/[0.05] py-3 text-xs font-semibold text-white/75 hover:text-white"
            >
              {t("skip", lang)}
            </button>
          </div>
        </div>

        <HelpSheet
          open={help}
          onClose={() => setHelp(false)}
          exercise={exercise}
          lang={lang}
          onStop={() => {
            setHelp(false);
            finish(true);
          }}
          onPain={() => {
            setHelp(false);
            finish(true);
          }}
        />
      </main>
    );
  }

  // STAGE 1.5: Calm Spoken 3-2-1 Countdown
  if (mode === "countdown") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col items-center justify-center bg-studio px-6 text-center text-white">
        <p className="text-sm font-semibold text-white/75">{exercise.name[lang]}</p>
        <div className="mt-6 flex h-32 w-32 items-center justify-center rounded-full border-4 border-white/25 bg-white/10 text-6xl font-extrabold tabular-nums">
          {countdownVal}
        </div>
        <h1 className="mt-6 text-xl font-bold">
          {lang === "ml" ? "വളരെ പതുക്കെ തുടങ്ങാൻ തയ്യാറാകൂ" : "Prepare to move slowly"}
        </h1>
        <button
          type="button"
          onClick={() => setMode("intro")}
          className="mt-8 rounded-xl border border-white/20 px-4 py-2.5 text-xs font-semibold text-white/80"
        >
          {lang === "ml" ? "തിരികെ" : "Cancel"}
        </button>
      </main>
    );
  }

  // STAGE 2A: Manual Tap Mode with live 3D pacer and voice cue
  if (mode === "manual") {
    const pct = Math.min(100, Math.round((manualReps / target) * 100));
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between bg-studio px-4 pb-6 pt-4 text-white">
        <div className="space-y-3.5">
          <div className="flex items-center justify-between">
            <h1 className="text-base font-bold text-white">{exercise.name[lang]}</h1>
            <button
              type="button"
              onClick={() => setHelp(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-white/15 bg-white/10 px-3 text-xs font-semibold text-white"
            >
              <IconMic size={13} />
              <span>{t("help", lang)}</span>
            </button>
          </div>

          <Demo3D exercise={exercise} height={260} lang={lang} compact />

          <div
            role="status"
            aria-live="polite"
            className="rounded-xl border border-white/12 bg-white/10 px-4 py-2.5 text-center text-sm font-semibold text-white"
          >
            {manualPrompt}
          </div>

          <div className="rounded-2xl border border-white/12 bg-white/[0.06] p-4 text-center">
            <p className="text-xs font-semibold text-white/70">
              {lang === "ml" ? "പൂർത്തിയാക്കിയത്" : "Completed reps"}
            </p>
            <p className="mt-1 text-5xl font-extrabold tracking-tight tabular-nums text-white">
              {manualReps}
              <span className="text-xl font-semibold text-white/75">/{target}</span>
            </p>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>
        </div>

        <div className="mt-4 space-y-2.5">
          <BigButton
            onClick={() => {
              const next = manualReps + 1;
              setManualReps(next);
              if (next >= target) {
                finished.current = true;
                speak(
                  lang === "ml"
                    ? "നന്നായി. ഈ വ്യായാമം പൂർത്തിയായി, നിർത്താം."
                    : "Well done. Target reached, stop and rest.",
                  lang
                );
                onDone(
                  {
                    exerciseId: exercise.id,
                    plannedReps: target,
                    completedReps: next,
                    targetReps: target,
                    peakAngle: exercise.angle.targetAngle,
                    quality: 1,
                    skipped: false,
                    reps: Array.from({ length: next }, (_, i) => ({
                      index: i + 1,
                      peakAngle: exercise.angle.targetAngle,
                      reachedTarget: true,
                      durationMs: 0,
                    })),
                  },
                  false
                );
              } else {
                speak(String(next), lang);
              }
            }}
          >
            {lang === "ml" ? "ഒരു തവണ കഴിഞ്ഞു (+1)" : "Count 1 rep (+1)"}
          </BigButton>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setMode("camera")}
              className="rounded-xl border border-white/15 bg-white/10 py-3 text-xs font-semibold text-white"
            >
              {lang === "ml" ? "ക്യാമറയിലേക്ക്" : "Switch to camera"}
            </button>
            <button
              type="button"
              onClick={() => finish(true)}
              className="rounded-xl border border-white/12 bg-white/[0.05] py-3 text-xs font-semibold text-white/75"
            >
              {t("stop", lang)}
            </button>
          </div>
        </div>

        <HelpSheet
          open={help}
          onClose={() => setHelp(false)}
          exercise={exercise}
          lang={lang}
          onStop={() => {
            setHelp(false);
            finish(true);
          }}
          onPain={() => {
            setHelp(false);
            finish(true);
          }}
        />
      </main>
    );
  }

  // STAGE 2B: Full-Bleed Camera Guided Player
  const progress = Math.min(1, count / target);
  const romPct = Math.min(
    100,
    Math.max(
      0,
      Math.round(
        (Math.abs(angle - exercise.angle.restAngle) /
          Math.max(1, Math.abs(exercise.angle.targetAngle - exercise.angle.restAngle))) *
          100
      )
    )
  );

  return (
    <main className="relative h-dvh w-full overflow-hidden bg-studio text-white">
      <CameraStage exercise={exercise} active={mode === "camera" && !help} onFrame={onFrame} />

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-4 pb-6 pt-4">
        <div className="mx-auto max-w-[440px] space-y-2.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-emerald-400 transition-all duration-300"
              style={{ width: `${progress * 100}%` }}
            />
          </div>
          <div className="pointer-events-auto flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold text-white">{exercise.name[lang]}</h1>
              <p className="text-xs text-white/75">{anatomy.activeSummary[lang]}</p>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setMode("manual")}
                className="rounded-xl border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {lang === "ml" ? "മാനുവൽ" : "Manual"}
              </button>
              <button
                type="button"
                onClick={() => finish(true)}
                className="rounded-xl border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {t("stop", lang)}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Clinical HUD */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/70 to-transparent px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-12">
        <div className="mx-auto max-w-[440px] space-y-3">
          {overLimit && (
            <div
              role="alert"
              className="rounded-xl bg-crimson px-4 py-2.5 text-center text-sm font-bold text-white"
            >
              {t("tooFar", lang)}
            </div>
          )}

          {cue && !overLimit && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl border border-white/15 bg-black/80 px-4 py-2 text-center text-sm font-semibold text-white"
            >
              {cue}
            </div>
          )}

          <div className="pointer-events-auto flex items-end justify-between gap-3 rounded-2xl border border-white/15 bg-black/80 px-5 py-4">
            <div>
              <p className="text-xs font-semibold text-white/70">{t("rep", lang)}</p>
              <p className="text-5xl font-extrabold leading-none tabular-nums">
                {count}
                <span className="text-xl font-semibold text-white/75">/{target}</span>
              </p>
            </div>

            <div className="text-center">
              <p className="text-xs font-semibold text-white/70">ROM</p>
              <p className="font-mono text-2xl font-bold tabular-nums text-emerald-300">
                {seen ? `${angle}°` : "--"}
              </p>
              <div className="mt-1 h-1 w-16 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-100"
                  style={{ width: `${romPct}%` }}
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => setHelp(true)}
              className="flex flex-col items-center justify-center gap-1 rounded-xl bg-crimson px-4 py-2.5 text-xs font-bold text-white transition active:scale-95"
            >
              <IconMic size={17} />
              <span>{lang === "ml" ? "വേദന?" : "Pain?"}</span>
            </button>
          </div>
        </div>
      </div>

      <HelpSheet
        open={help}
        onClose={() => setHelp(false)}
        exercise={exercise}
        lang={lang}
        onStop={() => {
          setHelp(false);
          finish(true);
        }}
        onPain={() => {
          setHelp(false);
          finish(true);
        }}
      />
    </main>
  );
}
