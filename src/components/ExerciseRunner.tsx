import { useCallback, useEffect, useRef, useState } from "react";
import { CameraStage, type CameraFacing, type StageState } from "./CameraStage";
import { Demo3D } from "./Demo3D";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import { isCameraReady } from "../data/exercises";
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
  onPainNote,
}: {
  exercise: Exercise;
  reps: number;
  sets: number;
  lang: Lang;
  stepIndex?: number;
  totalSteps?: number;
  onDone: (log: ExerciseLog, stopped: boolean) => void;
  onPainNote?: (note: string) => void;
}) {
  const target = reps * sets;
  const counterRef = useRef(new RepCounter(exercise.angle));
  const smoothRef = useRef<number | null>(null);
  const lastTsRef = useRef(0);
  const lastFastWarnRef = useRef(0);

  const [count, setCount] = useState(0);
  const [angle, setAngle] = useState(0);
  const [cue, setCue] = useState<string | null>(null);
  const [overLimit, setOverLimit] = useState(false);
  const [tooFast, setTooFast] = useState(false);
  const [help, setHelp] = useState(false);
  const [seen, setSeen] = useState(false);
  const [mode, setMode] = useState<"intro" | "framecheck" | "countdown" | "camera" | "manual">("intro");
  const [camFacing, setCamFacing] = useState<CameraFacing>("user");
  const [nextMode, setNextMode] = useState<"camera" | "manual">("camera");
  const [frameProgress, setFrameProgress] = useState(0);
  const frameGoodRef = useRef(0);
  const frameLockedRef = useRef(false);
  const [countdownVal, setCountdownVal] = useState(3);
  const [manualReps, setManualReps] = useState(0);
  const [manualPrompt, setManualPrompt] = useState<string>(
    lang === "ml" ? "പതുക്കെ തുടങ്ങാം" : "Move slowly with the 3D pace"
  );
  const manualBonusRef = useRef(0);
  const finished = useRef(false);
  const lastSpokenMilestoneRep = useRef(0);

  const anatomy = EXERCISE_ANATOMY[exercise.id];
  const cameraRecommended = isCameraReady(exercise.id);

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

  // Spoken framing instruction before countdown in camera mode
  useEffect(() => {
    if (mode !== "framecheck") return;
    frameGoodRef.current = 0;
    frameLockedRef.current = false;
    setFrameProgress(0);
    speak(
      lang === "ml"
        ? "നിങ്ങളുടെ വ്യായാമം ചെയ്യുന്ന ഭാഗം ക്യാമറയിൽ പൂർണമായി കാണുന്ന രീതിയിൽ അല്പം പിന്നോട്ട് നിൽക്കുകയോ ഇരിക്കുകയോ ചെയ്യൂ."
        : "Step or sit back until your whole limb appears inside the camera frame.",
      lang
    );
    return () => stopSpeaking();
  }, [mode, lang]);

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

  // Sync Android status bar theme-color with dark studio/camera exercise stage
  useEffect(() => {
    const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
    if (!meta) return;
    meta.content = "#0A0C0F";
    return () => {
      meta.content = "#F7F7F5";
    };
  }, []);

  // Keep phone screen awake while patient exercises 2m away in camera or manual mode
  useEffect(() => {
    if (mode !== "camera" && mode !== "manual") return;
    let active = true;
    let sentinel: { release?: () => Promise<void> } | null = null;
    const req = async () => {
      try {
        const wl = (navigator as Navigator & {
          wakeLock?: { request: (type: "screen") => Promise<{ release: () => Promise<void> }> };
        }).wakeLock;
        if (wl && active && document.visibilityState === "visible") {
          sentinel = await wl.request("screen");
        }
      } catch {
        /* ignored on unsupported browsers or battery-saver restrictions */
      }
    };
    const onVis = () => {
      if (document.visibilityState === "visible") void req();
    };
    void req();
    document.addEventListener("visibilitychange", onVis);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVis);
      void sentinel?.release?.().catch(() => {});
    };
  }, [mode]);

  const buildLog = useCallback(
    (stopped: boolean): ExerciseLog => {
      const c = counterRef.current;
      const camCount = c.total;
      const bonus = manualBonusRef.current;
      const totalCompleted = Math.min(target, camCount + bonus);
      const extraNeeded = Math.max(0, totalCompleted - camCount);
      const extraReps = Array.from({ length: extraNeeded }, (_, i) => ({
        index: camCount + i + 1,
        peakAngle: exercise.angle.targetAngle,
        reachedTarget: true,
        durationMs: 0,
      }));
      const combinedReps = [...c.results, ...extraReps];
      const quality =
        totalCompleted > 0 ? (c.quality * camCount + extraNeeded) / totalCompleted : 0;

      return {
        exerciseId: exercise.id,
        plannedReps: target,
        completedReps: totalCompleted,
        targetReps: target,
        peakAngle:
          camCount > 0 || extraNeeded === 0
            ? Math.max(c.peakAngle, extraNeeded > 0 ? exercise.angle.targetAngle : 0)
            : exercise.angle.targetAngle,
        quality,
        skipped: stopped && totalCompleted === 0,
        reps: combinedReps,
      };
    },
    [exercise.id, target, exercise.angle.targetAngle]
  );

  const skipExercise = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    stopSpeaking();
    onDone(buildLog(true), false);
  }, [buildLog, onDone]);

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

  const handleCameraCheck = useCallback(
    (note?: string) => {
      if (note) onPainNote?.(note);
      setHelp(false);
      setMode("camera");
      speak(
        lang === "ml"
          ? "ക്യാമറ പരിശോധന തുറന്നു. പതുക്കെ ഒരു തവണ ചെയ്യൂ, നിങ്ങളുടെ ചലനകോൺ ശരിയാണോ എന്ന് നോക്കാം."
          : "Camera form check is active. Perform one slow rep so Motive can verify your joint angle in real time.",
        lang
      );
    },
    [lang, onPainNote]
  );

  const handlePainStop = useCallback(
    (where: string, note?: string) => {
      onPainNote?.(note || `Pain reported at ${where} during ${exercise.name.en}.`);
      setHelp(false);
      finish(true);
    },
    [exercise.name.en, finish, onPainNote]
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
      const prevV = smoothRef.current ?? v;
      smoothRef.current = v;
      setAngle(Math.round(v));
      if (!seen) setSeen(true);

      // Live clinical tempo guard: warn gently if patient jerks or moves too fast
      const degPerSec = dt > 8 ? (Math.abs(v - prevV) / dt) * 1000 : 0;
      const movingFast = degPerSec > 58 && exercise.angle.targetAngle > 0;
      setTooFast(movingFast);
      if (movingFast && now - lastFastWarnRef.current > 4500) {
        lastFastWarnRef.current = now;
        speak(
          lang === "ml"
            ? "അൽപം കൂടി പതുക്കെ ചലിപ്പിക്കൂ, തിടുക്കം വേണ്ട."
            : "Slow down slightly, move gently with control.",
          lang
        );
      }

      const u = counterRef.current.update(v, Date.now(), dt);
      setCount(u.reps);
      setOverLimit(u.overLimit);
      const totalNow = Math.min(target, u.reps + manualBonusRef.current);

      if (u.cue) {
        setCue(S[u.cue][lang]);
        speak(S[u.cue][lang], lang, u.cue);
      }
      const halfway = Math.max(2, Math.floor(target / 2));
      if (totalNow > lastSpokenMilestoneRep.current && totalNow < target) {
        if (totalNow === halfway) {
          lastSpokenMilestoneRep.current = totalNow;
          speak(
            lang === "ml"
              ? "പകുതി കഴിഞ്ഞു! വളരെ നന്നായി ചെയ്യുന്നു."
              : "Halfway there. Steady, controlled movement.",
            lang
          );
        } else if (totalNow === target - 2 && target >= 5) {
          lastSpokenMilestoneRep.current = totalNow;
          speak(
            lang === "ml" ? "ഇനി രണ്ട് തവണ കൂടി മാത്രം." : "Just two more reps.",
            lang
          );
        }
      }
      if (totalNow >= target) finish(false);
    },
    [lang, seen, target, finish]
  );

  const onFrameCheck = useCallback(
    (s: StageState) => {
      if (frameLockedRef.current) return;
      if (s.ok) {
        frameGoodRef.current = Math.min(8, frameGoodRef.current + 1);
        setFrameProgress(Math.round((frameGoodRef.current / 8) * 100));
        if (frameGoodRef.current >= 8) {
          frameLockedRef.current = true;
          speak(
            lang === "ml" ? "ശരിയാണ്, നമുക്ക് തുടങ്ങാം." : "Camera locked cleanly!",
            lang
          );
          setNextMode("camera");
          setMode("countdown");
        }
      } else {
        frameGoodRef.current = Math.max(0, frameGoodRef.current - 1);
        setFrameProgress(Math.round((frameGoodRef.current / 8) * 100));
      }
    },
    [lang]
  );

  const beginCountdown = (targetMode: "camera" | "manual") => {
    setNextMode(targetMode);
    if (targetMode === "camera") {
      setMode("framecheck");
    } else {
      setMode("countdown");
    }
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

          {!cameraRecommended && (
            <p className="rounded-xl border border-white/15 bg-white/[0.06] px-3 py-2 text-center text-xs text-white/80">
              {lang === "ml"
                ? "ഈ വ്യായാമത്തിലെ ചെറിയ / ഐസോമെട്രിക് ചലനങ്ങൾക്ക് 3D മാർഗ്ഗനിർദ്ദേശത്തോടുകൂടിയ മാനുവൽ മോഡാണ് ഏറ്റവും കൃത്യം."
                : "Guided Manual pacer is recommended for static holds or small-joint exercises."}
            </p>
          )}

          {cameraRecommended ? (
            <>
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
                  onClick={skipExercise}
                  className="rounded-xl border border-white/12 bg-white/[0.05] py-3 text-xs font-semibold text-white/75 hover:text-white"
                >
                  {t("skip", lang)}
                </button>
              </div>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => beginCountdown("manual")}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-white py-3.5 text-[15px] font-bold text-ink transition hover:bg-paper active:scale-[0.99]"
              >
                <IconHand size={18} className="text-moss" />
                <span>
                  {lang === "ml"
                    ? "തയ്യാറാണ്, 3D പെയ്സർ തുടങ്ങുക (മാനുവൽ)"
                    : "Yes, I'm ready (Guided Manual)"}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => beginCountdown("camera")}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-white/10 py-3 text-xs font-semibold text-white hover:bg-white/15"
                >
                  <IconCamera size={15} />
                  <span>{lang === "ml" ? "ക്യാമറ ഉപയോഗിക്കുക" : "Use Camera"}</span>
                </button>
                <button
                  type="button"
                  onClick={skipExercise}
                  className="rounded-xl border border-white/12 bg-white/[0.05] py-3 text-xs font-semibold text-white/75 hover:text-white"
                >
                  {t("skip", lang)}
                </button>
              </div>
            </>
          )}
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
          onPain={handlePainStop}
          onCheckCamera={handleCameraCheck}
        />
      </main>
    );
  }

  // STAGE 1.25: Pre-Countdown Live Camera Alignment Check
  if (mode === "framecheck") {
    return (
      <main className="relative h-dvh w-full overflow-hidden bg-studio text-white">
        <CameraStage
          exercise={exercise}
          active
          onFrame={onFrameCheck}
          facing={camFacing}
          onFacingChange={setCamFacing}
          lang={lang}
        />

        <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-4 pb-6 pt-4">
          <div className="mx-auto flex max-w-[440px] items-center justify-between gap-2 pointer-events-auto">
            <div>
              <p className="text-xs font-bold uppercase tracking-wide text-emerald-300">
                {lang === "ml" ? "ക്യാമറ പരിശോധന" : "Camera frame check"}
              </p>
              <h1 className="text-base font-bold text-white">{exercise.name[lang]}</h1>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  setCamFacing((prev) => (prev === "user" ? "environment" : "user"))
                }
                className="rounded-xl border border-white/20 bg-black/55 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                {camFacing === "user"
                  ? lang === "ml"
                    ? "പിൻ ക്യാമറ"
                    : "Rear"
                  : lang === "ml"
                  ? "മുൻ ക്യാമറ"
                  : "Front"}
              </button>
              <button
                type="button"
                onClick={() => setMode("intro")}
                className="rounded-xl border border-white/20 bg-black/55 px-3 py-1.5 text-xs font-semibold text-white"
              >
                {lang === "ml" ? "തിരികെ" : "Back"}
              </button>
            </div>
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/95 via-black/80 to-transparent px-4 pb-[max(20px,env(safe-area-inset-bottom))] pt-12">
          <div className="pointer-events-auto mx-auto max-w-[440px] space-y-3 rounded-2xl border border-white/15 bg-black/80 p-4">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span className="text-white">
                  {frameProgress > 0
                    ? lang === "ml"
                      ? "ശരീരം കണ്ടെത്തി, അനങ്ങാതെ നിൽക്കൂ..."
                      : "Body detected, holding steady..."
                    : lang === "ml"
                    ? "മുഴുവൻ കൈ/കാൽ ഫ്രെയിമിൽ വരട്ടെ"
                    : "Keep your whole exercising limb in frame"}
                </span>
                <span className="tabular-nums text-emerald-300">{frameProgress}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-white/20">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                  style={{ width: `${frameProgress}%` }}
                />
              </div>
            </div>

            <p className="text-xs text-white/75">{exercise.setup[lang]}</p>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  frameLockedRef.current = true;
                  setNextMode("camera");
                  setMode("countdown");
                }}
                className="rounded-xl bg-white py-3 text-xs font-bold text-ink"
              >
                {lang === "ml" ? "ഇപ്പോൾ തുടങ്ങുക (3-2-1)" : "Start anyway (3-2-1)"}
              </button>
              <button
                type="button"
                onClick={() => {
                  frameLockedRef.current = true;
                  setNextMode("manual");
                  setMode("countdown");
                }}
                className="rounded-xl border border-white/20 bg-white/10 py-3 text-xs font-semibold text-white"
              >
                {lang === "ml" ? "മാനുവൽ മോഡ്" : "Use Manual instead"}
              </button>
            </div>
          </div>
        </div>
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
    const manualDisplayTotal = Math.min(target, count + manualReps);
    const pct = Math.min(100, Math.round((manualDisplayTotal / target) * 100));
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
              {manualDisplayTotal}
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
              const nextBonus = manualReps + 1;
              manualBonusRef.current = nextBonus;
              setManualReps(nextBonus);
              const next = Math.min(target, counterRef.current.total + nextBonus);
              if (next >= target) {
                finish(false);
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
          onPain={handlePainStop}
          onCheckCamera={handleCameraCheck}
        />
      </main>
    );
  }

  // STAGE 2B: Full-Bleed Camera Guided Player
  const cameraDisplayTotal = Math.min(target, count + manualReps);
  const progress = Math.min(1, cameraDisplayTotal / target);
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
      <CameraStage
        exercise={exercise}
        active={mode === "camera" && !help}
        onFrame={onFrame}
        facing={camFacing}
        onFacingChange={setCamFacing}
        lang={lang}
        fullBleed
      />

      {/* Top HUD */}
      <div className="pointer-events-none absolute inset-x-0 top-0 bg-gradient-to-b from-black/85 via-black/45 to-transparent px-4 pb-6 pt-[max(16px,env(safe-area-inset-top))]">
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
                onClick={() =>
                  setCamFacing((prev) => (prev === "user" ? "environment" : "user"))
                }
                aria-label={lang === "ml" ? "ക്യാമറ തിരിക്കുക" : "Flip camera"}
                className="rounded-xl border border-white/20 bg-black/55 px-2.5 py-1.5 text-xs font-semibold text-white"
              >
                {camFacing === "user"
                  ? lang === "ml"
                    ? "പിൻ ക്യാമറ"
                    : "Rear"
                  : lang === "ml"
                  ? "മുൻ ക്യാമറ"
                  : "Front"}
              </button>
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
          {/* Live Real-Time Camera Form Coaching Banner */}
          {overLimit && (
            <div
              role="alert"
              className="rounded-xl bg-crimson px-4 py-2.5 text-center text-sm font-bold text-white"
            >
              {t("tooFar", lang)}
            </div>
          )}

          {!overLimit && tooFast && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-xl bg-amber px-4 py-2.5 text-center text-sm font-bold text-white"
            >
              {lang === "ml"
                ? "കുറച്ചുകൂടി പതുക്കെ, നിയന്ത്രണത്തോടെ ചലിപ്പിക്കൂ"
                : "Slow down slightly, move smoothly with control"}
            </div>
          )}

          {!overLimit && !tooFast && (
            <div
              role="status"
              aria-live="polite"
              className={`rounded-xl border px-4 py-2 text-center text-sm font-semibold ${
                seen && romPct >= 75
                  ? "border-emerald-400/50 bg-emerald-950/85 text-emerald-200"
                  : "border-white/15 bg-black/80 text-white"
              }`}
            >
              {cue
                ? cue
                : seen && romPct >= 75
                ? lang === "ml"
                  ? "ശരിയാണ്! ഈ സ്ഥാനത്ത് പതുക്കെ പിടിക്കൂ"
                  : "Great form, hold steadily here"
                : exercise.cues[lang][0]}
            </div>
          )}

          <div className="pointer-events-auto flex items-end justify-between gap-3 rounded-2xl border border-white/15 bg-black/80 px-5 py-4">
            <div>
              <p className="text-xs font-semibold text-white/70">{t("rep", lang)}</p>
              <p className="text-5xl font-extrabold leading-none tabular-nums">
                {cameraDisplayTotal}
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
        onPain={handlePainStop}
        onCheckCamera={handleCameraCheck}
      />
    </main>
  );
}
