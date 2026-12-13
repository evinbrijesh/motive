import { useEffect, useMemo, useState } from "react";
import { BigButton, Card, PainScale, Sheet, t } from "../components/ui";
import { ExerciseRunner } from "../components/ExerciseRunner";
import { IconArrowLeft, IconLock, IconPhone, IconShield } from "../components/Icons";
import { EXERCISES, itemToExercise } from "../data/exercises";
import { db } from "../lib/db";
import { speak, stopSpeaking } from "../lib/voice";
import { setSessionBackInterceptor, useApp } from "../store";
import type { ExerciseLog, PlanItem } from "../types";

type Phase = "pain" | "run" | "painAfter" | "redflag";

export function Session() {
  const { patient, plan, lang, focusExerciseId, setScreen, setLastSession } = useApp();
  const [phase, setPhase] = useState<Phase>("pain");
  const [index, setIndex] = useState(0);
  const [painBefore, setPainBefore] = useState<number | null>(null);
  const [painAfter, setPainAfter] = useState<number | null>(null);
  const [logs, setLogs] = useState<ExerciseLog[]>([]);
  const [voiceNotes, setVoiceNotes] = useState<string[]>([]);
  const [startedAt] = useState(Date.now());
  const [confirmLeave, setConfirmLeave] = useState(false);

  // Dictate pain check prompt calmly when entering pre- or post-session check
  useEffect(() => {
    if (phase === "pain") {
      speak(
        lang === "ml"
          ? "വ്യായാമം തുടങ്ങുന്നതിന് മുൻപ് ഇപ്പോൾ എത്ര വേദനയുണ്ട് എന്ന് പൂജ്യം മുതൽ പത്ത് വരെ തിരഞ്ഞെടുക്കൂ."
          : "Before we start, tap how much pain you feel right now from zero to ten.",
        lang
      );
      return () => stopSpeaking();
    }
    if (phase === "painAfter") {
      speak(
        lang === "ml"
          ? "വ്യായാമം കഴിഞ്ഞു. ഇപ്പോൾ വേദന എത്രയാണെന്ന് തിരഞ്ഞെടുക്കൂ."
          : "Exercise complete. Tap your pain level right now so we can record your recovery.",
        lang
      );
      return () => stopSpeaking();
    }
  }, [phase, lang]);

  const items: PlanItem[] = useMemo(() => {
    if (!plan) return [];
    if (!focusExerciseId) return plan.items;
    const found = plan.items.find((i) => i.exerciseId === focusExerciseId);
    if (found) {
      return [found, ...plan.items.filter((i) => i.exerciseId !== focusExerciseId)];
    }
    const ex = EXERCISES[focusExerciseId];
    return [{ exerciseId: ex.id, reps: ex.defaultReps, sets: ex.sets }];
  }, [plan, focusExerciseId]);

  const guardActive =
    Boolean(patient?.id && plan && items.length) &&
    patient?.phase !== "immobilization" &&
    (phase === "run" || phase === "painAfter");

  useEffect(() => {
    if (!guardActive) {
      setSessionBackInterceptor(null);
      return;
    }
    setSessionBackInterceptor(() => {
      setConfirmLeave(true);
      return true;
    });
    return () => setSessionBackInterceptor(null);
  }, [guardActive]);

  if (!patient?.id || !plan || !items.length) return null;

  const leaveSheet = (
    <Sheet
      open={confirmLeave}
      onClose={() => setConfirmLeave(false)}
      title={lang === "ml" ? "വ്യായാമം നിർത്തണോ?" : "Leave active exercise?"}
      lang={lang}
    >
      <div className="space-y-3">
        <h2 className="text-xl font-bold text-ink">
          {lang === "ml" ? "വ്യായാമം നിർത്തണോ?" : "Leave active exercise?"}
        </h2>
        <p className="text-sm leading-relaxed text-slate">
          {lang === "ml"
            ? "ഇപ്പോൾ തിരികെ പോയാൽ പൂർത്തിയാകാത്ത ഇന്നത്തെ സെഷൻ സേവ് ആകില്ല."
            : "Going back now will exit today's unfinished session without saving."}
        </p>
        <div className="space-y-2.5 pt-1">
          <BigButton onClick={() => setConfirmLeave(false)}>
            {lang === "ml" ? "വ്യായാമം തുടരുക" : "Continue exercise"}
          </BigButton>
          <BigButton
            variant="danger"
            onClick={() => {
              setConfirmLeave(false);
              setSessionBackInterceptor(null);
              stopSpeaking();
              setScreen("home");
            }}
          >
            {lang === "ml" ? "നിർത്തി ഹോമിലേക്ക് മടങ്ങുക" : "Stop & go home"}
          </BigButton>
        </div>
      </div>
    </Sheet>
  );

  // Enforce immobilization safety rule even if navigated directly
  if (patient.phase === "immobilization") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between px-4 pb-8 pt-6">
        <div className="space-y-4">
          <button
            type="button"
            onClick={() => setScreen("home")}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink"
            aria-label={t("backHome", lang)}
          >
            <IconArrowLeft size={18} />
          </button>
          <Card className="space-y-3 border-crimson/35 bg-crimsonSoft">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-crimson text-white">
              <IconLock size={20} />
            </div>
            <h1 className="text-xl font-extrabold text-ink">
              {lang === "ml"
                ? "ഇമ്മൊബിലൈസേഷൻ ഘട്ടത്തിൽ വ്യായാമം അനുവദനീയമല്ല"
                : "Exercises paused during immobilization"}
            </h1>
            <p className="text-sm leading-relaxed text-slate">
              {lang === "ml"
                ? "ഫിസിയോതെറാപ്പിസ്റ്റ് മൊബിലൈസേഷൻ അനുമതി നൽകിയ ശേഷം മാത്രം വ്യായാമം തുടങ്ങുക."
                : "Motive locks active sessions until your physiotherapist switches your case to mobilization."}
            </p>
          </Card>
        </div>
        <BigButton onClick={() => setScreen("home")}>{t("backHome", lang)}</BigButton>
      </main>
    );
  }

  const save = async (
    finalPain: number,
    redFlag: boolean,
    extraNote?: string,
    goToSummary = !redFlag
  ) => {
    const mergedNote = [
      extraNote || (redFlag ? "Patient reported high or rising pain; session stopped." : ""),
      ...voiceNotes,
    ]
      .filter(Boolean)
      .join(" | ");

    const session = {
      patientId: patient.id!,
      startedAt,
      endedAt: Date.now(),
      painBefore: painBefore ?? 0,
      painAfter: finalPain,
      redFlag,
      logs,
      note: mergedNote || undefined,
    };
    const id = await db.sessions.add(session);
    setLastSession({ ...session, id }, redFlag);
    if (goToSummary) setScreen("summary");
  };

  if (phase === "pain") {
    return (
      <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between px-4 pb-8 pt-5">
        <div className="space-y-5">
          <header className="flex items-center justify-between">
            <button
              type="button"
              onClick={() => setScreen("home")}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink"
              aria-label={t("backHome", lang)}
            >
              <IconArrowLeft size={18} />
            </button>
            <span className="rounded-lg bg-mossSoft px-3 py-1 text-xs font-bold text-moss">
              {lang === "ml" ? "ഘട്ടം 1 / 3 · വേദന പരിശോധന" : "Step 1 of 3 · Pain check"}
            </span>
            <div className="w-10" />
          </header>

          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">
              {t("painTitle", lang)}
            </h1>
            <p className="mt-1 text-sm text-slate">
              {items.length} {t("exercises", lang)} · {plan.therapistName}
            </p>
          </div>

          <Card>
            <PainScale value={painBefore} onChange={setPainBefore} lang={lang} />
          </Card>

          <p className="px-1 text-xs leading-relaxed text-slate">
            {lang === "ml"
              ? "വേദന 7 അല്ലെങ്കിൽ അതിൽ കൂടുതലാണെങ്കിൽ ഇന്ന് വ്യായാമം തുടങ്ങില്ല. സുരക്ഷയ്ക്കായി ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കാം."
              : "If pain is 7 or above, Motive stops today's session so you can call your physiotherapist."}
          </p>
        </div>

        <div className="pt-6">
          <BigButton
            disabled={painBefore === null}
            onClick={() => {
              if (painBefore !== null && painBefore >= 7) {
                setPhase("redflag");
                speak(
                  lang === "ml"
                    ? "ഇന്ന് വ്യായാമം നിർത്തുക. ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കുക."
                    : "Pain is high. Stopping today's session safely; please contact your physiotherapist.",
                  lang
                );
                void save(
                  painBefore,
                  true,
                  `Pre-session pain ${painBefore}/10; session halted safely before starting.`,
                  false
                );
                return;
              }
              speak(
                lang === "ml"
                  ? "വേദന സുരക്ഷിത പരിധിയിലാണ്. 3D ചലനം കാണാം."
                  : "Pain level is safe. Let's review the 3D demonstration.",
                lang
              );
              setPhase("run");
            }}
          >
            {t("startSession", lang)}
          </BigButton>
        </div>
      </main>
    );
  }

  if (phase === "run") {
    const item = items[index];
    const exercise = itemToExercise(item, patient.affectedSide);
    return (
      <>
        <ExerciseRunner
          key={`${item.exerciseId}-${index}`}
          exercise={exercise}
          reps={item.reps}
          sets={item.sets}
          lang={lang}
          stepIndex={index}
          totalSteps={items.length}
          onPainNote={(n) => setVoiceNotes((prev) => [...prev, n])}
          onDone={(log, stopped) => {
            const next = [...logs, log];
            setLogs(next);
            if (stopped) {
              setPhase("painAfter");
              return;
            }
            if (index + 1 < items.length) setIndex(index + 1);
            else setPhase("painAfter");
          }}
        />
        {leaveSheet}
      </>
    );
  }

  if (phase === "painAfter") {
    return (
      <>
        <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between px-4 pb-8 pt-5">
          <div className="space-y-5">
            <div className="flex justify-center">
              <span className="rounded-lg bg-mossSoft px-3 py-1 text-xs font-bold text-moss">
                {lang === "ml" ? "അവസാന ഘട്ടം · വേദന പരിശോധന" : "Final step · Post-check"}
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-extrabold tracking-tight text-ink">
                {t("painAfter", lang)}
              </h1>
              <p className="mt-1 text-sm text-slate">
                {lang === "ml"
                  ? `മുൻപ് രേഖപ്പെടുത്തിയത്: ${painBefore ?? 0}/10`
                  : `Before session: ${painBefore ?? 0}/10`}
              </p>
            </div>

            <Card>
              <PainScale value={painAfter} onChange={setPainAfter} lang={lang} />
            </Card>
          </div>

          <div className="pt-6">
            <BigButton
              disabled={painAfter === null}
              onClick={() => {
                const p = painAfter ?? 0;
                const rose = p - (painBefore ?? 0) >= 3;
                const red = p >= 7 || rose;
                if (red) {
                  setPhase("redflag");
                  speak(
                    lang === "ml"
                      ? "ഇന്ന് വ്യായാമം നിർത്തുക. ഫിസിയോതെറാപ്പിസ്റ്റിനെ വിളിക്കുക."
                      : "Please stop today and call your physiotherapist.",
                    lang
                  );
                  void save(p, true, undefined, false);
                  return;
                }
                speak(
                  lang === "ml"
                    ? "നന്നായി. ഇന്നത്തെ വ്യായാമം പൂർത്തിയായി."
                    : "Well done. Today's session is complete.",
                  lang
                );
                void save(p, false);
              }}
            >
              {t("finish", lang)}
            </BigButton>
          </div>
        </main>
        {leaveSheet}
      </>
    );
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-[440px] flex-col justify-between px-4 pb-8 pt-8">
      <div className="space-y-5">
        <div className="rounded-2xl bg-crimson p-6 text-white">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white/15">
            <IconShield size={24} />
          </div>
          <h1 className="mt-4 text-2xl font-extrabold tracking-tight">
            {t("redFlagTitle", lang)}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-white/90">
            {t("redFlagBody", lang)}
          </p>
        </div>

        {(() => {
          const cleanPhone = patient.therapistPhone?.replace(/[^\d+]/g, "") ?? "";
          if (cleanPhone.length >= 7) {
            return (
              <a
                href={`tel:${cleanPhone}`}
                className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white py-4 text-base font-bold text-ink shadow-card"
              >
                <IconPhone size={18} className="text-crimson" />
                <span>
                  {t("callCard", lang)} · {patient.therapistName || plan.therapistName} (
                  {patient.therapistPhone})
                </span>
              </a>
            );
          }
          if (patient.therapistEmail) {
            return (
              <div className="space-y-2">
                <a
                  href={`mailto:${patient.therapistEmail}?subject=${encodeURIComponent(
                    `Motive Urgent Pain Alert: ${patient.nameEn || patient.name}`
                  )}`}
                  className="flex w-full items-center justify-center gap-2.5 rounded-xl border border-line bg-white py-4 text-base font-bold text-ink shadow-card"
                >
                  <IconPhone size={18} className="text-crimson" />
                  <span>
                    {lang === "ml"
                      ? `ഫിസിയോയ്ക്ക് ഇമെയിൽ അയക്കുക · ${patient.therapistEmail}`
                      : `Email therapist · ${patient.therapistEmail}`}
                  </span>
                </a>
                <p className="text-center text-xs text-slate">
                  {lang === "ml"
                    ? "ഫോൺ നമ്പർ സേവ് ചെയ്തിട്ടില്ല. നിങ്ങളുടെ ഫിസിയോതെറാപ്പിസ്റ്റിനെ നേരിട്ട് വിളിക്കുക."
                    : "No therapist phone number saved on file. Call your clinic directly or alert via Gmail."}
                </p>
              </div>
            );
          }
          return (
            <div className="rounded-xl border border-crimson/25 bg-crimsonSoft/60 px-4 py-3 text-center text-xs font-semibold text-ink">
              {lang === "ml"
                ? "ഫിസിയോതെറാപ്പിസ്റ്റിന്റെ ഫോൺ നമ്പർ ലഭ്യമല്ല. ഉടൻ ക്ലിനിക്കിൽ നേരിട്ട് ബന്ധപ്പെടുക."
                : "No therapist phone number saved on file. Please call your physiotherapist or clinic directly."}
            </div>
          );
        })()}

        <p className="text-center text-xs text-slate">
          {lang === "ml"
            ? "ഇന്നത്തെ വേദനയും വിവരങ്ങളും റിപ്പോർട്ടിൽ സുരക്ഷിതമായി രേഖപ്പെടുത്തിയിട്ടുണ്ട്."
            : "Today's pain reading has been logged for your physiotherapist."}
        </p>
      </div>

      <BigButton variant="ghost" onClick={() => setScreen("summary")}>
        {t("summaryTitle", lang)}
      </BigButton>
    </main>
  );
}
