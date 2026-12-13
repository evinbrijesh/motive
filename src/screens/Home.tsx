import { useEffect, useState } from "react";
import { BigButton, Card, LangToggle, RecoveryRing, Sheet, WeekStrip, t } from "../components/ui";
import { Demo3D } from "../components/Demo3D";
import { FamilyVoiceCard } from "../components/FamilyVoiceCard";
import { InstallBanner } from "../components/InstallBanner";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { openVoiceCompanion, setVoiceCompanionOverrides } from "../components/VoiceOverlay";
import {
  IconBone,
  IconCalendar,
  IconChevronRight,
  IconCube3D,
  IconLock,
  IconLogOut,
  IconMail,
  IconMic,
  IconPhone,
  IconPlay,
  IconPlus,
  IconShare,
  IconShield,
  IconSpeaker,
  IconUnlock,
} from "../components/Icons";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import { EXERCISES, itemToExercise } from "../data/exercises";
import { downloadRehabReminderIcs, shareCaregiverChecklist } from "../lib/calendar";
import { sessionsFor, sessionsToday } from "../lib/db";
import { evaluateMilestones } from "../lib/milestones";
import { speak } from "../lib/voice";
import { useApp } from "../store";
import type { Exercise, Session } from "../types";

export function Home() {
  const {
    account,
    cases,
    patient,
    plan,
    lang,
    setLang,
    voiceEnabled,
    toggleVoice,
    seniorMode,
    toggleSeniorMode,
    advanceMilestoneWeek,
    selectCase,
    setScreen,
    openNewCase,
    openEditCase,
    openAnatomy,
    startSessionAt,
    signOut,
  } = useApp();
  const [today, setToday] = useState<Session[]>([]);
  const [recent, setRecent] = useState<Session[]>([]);
  const [preview, setPreview] = useState<Exercise | null>(null);
  const [showFullHome, setShowFullHome] = useState(false);
  const [toolNotice, setToolNotice] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!patient?.id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    Promise.all([sessionsToday(patient.id), sessionsFor(patient.id, 365)])
      .then(([tRows, rRows]) => {
        if (!alive) return;
        setToday(tRows);
        setRecent(rRows);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [patient?.id]);

  useEffect(() => {
    if (!patient || !plan) {
      setVoiceCompanionOverrides(null);
      return;
    }
    const evalM = evaluateMilestones(plan, recent);
    const w = plan.activeWeek ?? 1;
    const immobilized = patient.phase === "immobilization";
    const summary = immobilized
      ? lang === "ml"
        ? `നമസ്കാരം ${patient.name}. നിങ്ങളുടെ കേസ് ഇപ്പോൾ ഇമ്മൊബിലൈസേഷൻ വിശ്രമ ഘട്ടത്തിലാണ്. ഫിസിയോതെറാപ്പിസ്റ്റ് അനുമതി നൽകിയ ശേഷം വ്യായാമം തുടങ്ങാം.`
        : `Hello ${patient.name}. Your case is currently in the immobilization phase. Active exercises stay paused until cleared by your physiotherapist.`
      : lang === "ml"
      ? `നമസ്കാരം ${patient.name}. ഇന്ന് ആഴ്ച ${w}-ലെ ${plan.items.length} വ്യായാമങ്ങൾ ഉണ്ട്. ${evalM.healthierMessage.ml}`
      : `Hello ${patient.name}. You have ${plan.items.length} exercises for Week ${w} today. ${evalM.healthierMessage.en}`;

    setVoiceCompanionOverrides({
      milestoneSpeech: evalM.healthierMessage[lang],
      summarySpeech: summary,
      onStartSession: () => startSessionAt(),
      onOpenProgress: () => setScreen("progress"),
      onOpenAnatomy: () => openAnatomy(plan.items[0]?.exerciseId),
    });
    return () => setVoiceCompanionOverrides(null);
  }, [patient, plan, recent, lang, startSessionAt, setScreen, openAnatomy]);

  if (!patient || !plan) {
    return (
      <main className="mx-auto max-w-[440px] space-y-5 px-4 pb-28 pt-6">
        <header className="flex items-center justify-between">
          <h1 className="text-2xl font-extrabold text-ink">Motive</h1>
          <div className="flex items-center gap-2">
            <LangToggle lang={lang} onChange={setLang} />
            <button
              type="button"
              onClick={signOut}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink"
            >
              <IconLogOut size={15} />
              <span>{t("signOut", lang)}</span>
            </button>
          </div>
        </header>
        <Card className="space-y-4">
          <h2 className="text-lg font-bold text-ink">
            {lang === "ml" ? "സജീവ കേസുകൾ ഒന്നുമില്ല" : "No active rehab case yet"}
          </h2>
          <p className="text-sm text-slate">
            {lang === "ml"
              ? "നിങ്ങളുടെ പരിക്കിനനുസരിച്ചുള്ള പ്രതിമാസ വ്യായാമ പ്ലാൻ ലഭിക്കാൻ പുതിയ കേസ് തുടങ്ങുക."
              : "Start a new case to connect your physiotherapist and get your 4-week recovery plan."}
          </p>
          <BigButton onClick={() => setScreen("case_new")}>
            <IconPlus size={17} />
            <span>{lang === "ml" ? "പുതിയ കേസ് തുടങ്ങുക" : "Start new case"}</span>
          </BigButton>
        </Card>
      </main>
    );
  }

  const isImmobilized = patient.phase === "immobilization";
  const plannedRepsToday = plan.items.reduce((n, i) => n + i.reps * i.sets, 0);
  const doneRepsToday = today.reduce(
    (n, s) => n + s.logs.reduce((m, l) => m + l.completedReps, 0),
    0
  );
  const todayPct = plannedRepsToday
    ? Math.min(100, Math.round((doneRepsToday / plannedRepsToday) * 100))
    : 0;
  const doneToday = today.length > 0;
  const totalReps30d = recent.reduce(
    (n, s) => n + s.logs.reduce((m, l) => m + l.completedReps, 0),
    0
  );
  const activeWeek = plan.activeWeek ?? 1;
  const milestoneEval = evaluateMilestones(plan, recent);

  const summarySpeechText = isImmobilized
    ? lang === "ml"
      ? `നമസ്കാരം ${patient.name}. നിങ്ങളുടെ കേസ് ഇപ്പോൾ ഇമ്മൊബിലൈസേഷൻ വിശ്രമ ഘട്ടത്തിലാണ്. ഫിസിയോതെറാപ്പിസ്റ്റ് അനുമതി നൽകിയ ശേഷം വ്യായാമം തുടങ്ങാം.`
      : `Hello ${patient.name}. Your case is currently in the immobilization phase. Active exercises stay paused until cleared by your physiotherapist.`
    : lang === "ml"
    ? `നമസ്കാരം ${patient.name}. ഇന്ന് ആഴ്ച ${activeWeek}-ലെ ${plan.items.length} വ്യായാമങ്ങൾ ഉണ്ട്. ${milestoneEval.healthierMessage.ml}`
    : `Hello ${patient.name}. You have ${plan.items.length} exercises for Week ${activeWeek} today. ${milestoneEval.healthierMessage.en}`;

  const readSummaryAloud = () => {
    if (!voiceEnabled) toggleVoice();
    speak(summarySpeechText, lang);
  };

  return (
    <main className="mx-auto max-w-[440px] space-y-5 px-4 pb-28 pt-5">
      {/* Top Bar */}
      <header className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink">
              {patient.name}
            </h1>
            <p className="mt-0.5 truncate text-xs font-medium text-slate">
              {patient.condition} · {t(patient.affectedSide, lang)}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1.5">
            <LangToggle lang={lang} onChange={setLang} />
            <button
              type="button"
              onClick={signOut}
              aria-label={t("signOut", lang)}
              title={account ? `${account.name} (${t("signOut", lang)})` : t("signOut", lang)}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink hover:bg-paper"
            >
              <IconLogOut size={17} />
            </button>
          </div>
        </div>

        {/* Accessibility & Voice Toolbar (wraps cleanly on 360px phones & in Senior Mode) */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={toggleSeniorMode}
            aria-pressed={seniorMode}
            aria-label={lang === "ml" ? "വലിയ അക്ഷരം" : "Toggle large senior text"}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              seniorMode
                ? "border-ink bg-ink text-white"
                : "border-line bg-white text-ink hover:bg-paper"
            }`}
          >
            <span>A+</span>
            <span>{lang === "ml" ? "വലിയ അക്ഷരം" : "Large text"}</span>
          </button>
          <button
            type="button"
            onClick={openVoiceCompanion}
            aria-label={lang === "ml" ? "മലയാളം ശബ്ദ സഹായി" : "Open voice assistant"}
            className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-moss/30 bg-mossSoft px-3 text-xs font-bold text-moss hover:bg-moss hover:text-white"
          >
            <IconMic size={15} />
            <span>{lang === "ml" ? "ശബ്ദ സഹായി" : "Voice assistant"}</span>
          </button>
          <button
            type="button"
            onClick={readSummaryAloud}
            aria-label={lang === "ml" ? "ഇന്നത്തെ പ്ലാൻ കേൾക്കുക" : "Listen to today's plan"}
            className={`inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold transition ${
              voiceEnabled
                ? "border-line bg-white text-moss hover:bg-paper"
                : "border-line bg-paper text-slate opacity-65"
            }`}
          >
            <IconSpeaker size={15} />
            <span>{lang === "ml" ? "കേൾക്കുക" : "Listen"}</span>
          </button>
          {patient.therapistPhone && (
            <a
              href={`tel:${patient.therapistPhone.replace(/[^\d+]/g, "")}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-crimson/25 bg-crimsonSoft px-3 text-xs font-bold text-crimson"
            >
              <IconPhone size={14} />
              <span>{t("callCard", lang)}</span>
            </a>
          )}
        </div>
      </header>

      {/* Case Switcher + New / Edit Case Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="no-scrollbar flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto">
          {cases.map((c) => {
            const active = c.id === patient.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => void selectCase(c)}
                className={`shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-slate hover:text-ink"
                }`}
              >
                {c.condition.split(" - ")[0]}
              </button>
            );
          })}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={openEditCase}
            className="inline-flex items-center rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink hover:bg-paper"
          >
            {lang === "ml" ? "തിരുത്തുക" : "Edit"}
          </button>
          <button
            type="button"
            onClick={openNewCase}
            className="inline-flex items-center gap-1 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-moss hover:bg-mossSoft"
          >
            <IconPlus size={14} />
            <span>{lang === "ml" ? "പുതിയത്" : "New"}</span>
          </button>
        </div>
      </div>

      {/* Connected Physiotherapist Status Bar */}
      <div className="flex items-center justify-between gap-2 rounded-xl border border-line bg-white px-3.5 py-2.5 text-xs">
        <div className="flex min-w-0 items-center gap-2 text-ink">
          <IconMail size={15} className="shrink-0 text-moss" />
          <span className="truncate font-medium">
            {patient.therapistEmail
              ? `${patient.therapistName || "Physiotherapist"} (${patient.therapistEmail})`
              : lang === "ml"
              ? "ഫിസിയോ ജിമെയിൽ ചേർത്തിട്ടില്ല"
              : "No physiotherapist Gmail linked"}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setScreen("therapist")}
          className="shrink-0 font-semibold text-moss underline underline-offset-2"
        >
          {lang === "ml" ? "മാറ്റുക" : "Manage"}
        </button>
      </div>

      {/* Signed Physiotherapist Encouragement Note */}
      {patient.therapistNote && (
        <div className="flex items-start justify-between gap-3 rounded-2xl border border-moss/25 bg-mossSoft/70 px-4 py-3.5">
          <div className="min-w-0 space-y-1">
            <p className="text-[11px] font-extrabold uppercase tracking-wide text-moss">
              {lang === "ml"
                ? `${patient.therapistName || "ഫിസിയോതെറാപ്പിസ്റ്റ്"} നൽകിയ കുറിപ്പ്`
                : `Note from ${patient.therapistName || "Physiotherapist"}`}
            </p>
            <p className="text-xs font-medium leading-relaxed text-ink">
              "{patient.therapistNote}"
            </p>
          </div>
          <button
            type="button"
            onClick={() => speak(patient.therapistNote!, lang)}
            aria-label={lang === "ml" ? "ഡോക്ടറുടെ കുറിപ്പ് കേൾക്കുക" : "Hear physiotherapist note"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-moss/20 bg-white text-moss"
          >
            <IconSpeaker size={15} />
          </button>
        </div>
      )}

      {/* Calm Senior Mode keeps Home uncluttered; shows essentials above fold and expands details on demand */}
      {(!seniorMode || showFullHome) && (
        <>
          {/* 7-Day Adherence Strip */}
          <WeekStrip sessions={recent} lang={lang} />
        </>
      )}

      {/* 4-Week Clinical Milestone Progress Card */}
      <MilestoneJourney
        plan={plan}
        sessions={recent}
        lang={lang}
        compact
        isImmobilized={isImmobilized}
        onAdvanceWeek={advanceMilestoneWeek}
        onOpenFull={() => setScreen("progress")}
      />

      {/* Clinical Phase Gate: Immobilization Hold vs Mobilization Active Hero */}
      {isImmobilized ? (
        <section
          aria-label={lang === "ml" ? "ഇമ്മൊബിലൈസേഷൻ മുന്നറിയിപ്പ്" : "Immobilization safety hold"}
          className="space-y-4 rounded-2xl border-2 border-crimson/35 bg-crimsonSoft p-5 text-ink"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-crimson text-white">
              <IconLock size={20} />
            </div>
            <div className="space-y-1">
              <span className="inline-block rounded-md bg-white px-2 py-0.5 text-[11px] font-bold text-crimson border border-crimson/20">
                {lang === "ml" ? "ഇമ്മൊബിലൈസേഷൻ ഘട്ടം" : "Immobilization Phase"}
              </span>
              <h2 className="text-lg font-extrabold leading-snug text-ink">
                {lang === "ml"
                  ? "വ്യായാമങ്ങൾ സുരക്ഷയ്ക്കായി ലോക്ക് ചെയ്തിരിക്കുന്നു"
                  : "Active exercises are locked during immobilization"}
              </h2>
              <p className="text-sm leading-relaxed text-slate">
                {lang === "ml"
                  ? "എല്ലുകളും പേശികളും ശരിയായി കൂടുന്നതിന് ഈ ഘട്ടത്തിൽ വിശ്രമം ആവശ്യമാണ്. ഫിസിയോതെറാപ്പിസ്റ്റ് മൊബിലൈസേഷൻ ഘട്ടത്തിലേക്ക് മാറ്റിയ ശേഷം വ്യായാമം തുടങ്ങാം."
                  : "Active movement is blocked while you are in the immobilization/cast phase to protect healing tissue. Your physiotherapist can clear mobilization when ready."}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <BigButton variant="ghost" onClick={() => openAnatomy(plan.items[0]?.exerciseId)}>
              <IconCube3D size={16} />
              <span>{lang === "ml" ? "3D അനാട്ടമി കാണുക" : "View 3D anatomy"}</span>
            </BigButton>
            <BigButton variant="dark" onClick={() => setScreen("therapist")}>
              <IconUnlock size={16} />
              <span>{lang === "ml" ? "ഘട്ടം / പ്ലാൻ പരിശോധിക്കുക" : "Check clearance status"}</span>
            </BigButton>
          </div>
        </section>
      ) : (
        <section className="space-y-4 rounded-2xl border border-moss/25 bg-moss p-5 text-white shadow-float">
          <div className="flex items-center justify-between gap-4">
            <div className="min-w-0 space-y-1.5">
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/15 px-2.5 py-1 text-xs font-semibold text-white">
                <IconCalendar size={13} />
                <span>
                  {lang === "ml"
                    ? `ആഴ്ച ${activeWeek} · ${doneToday ? t("doneToday", lang) : t("notDoneToday", lang)}`
                    : `Week ${activeWeek} of 4 · ${doneToday ? t("doneToday", lang) : t("notDoneToday", lang)}`}
                </span>
              </span>
              <h2 className="text-xl font-extrabold leading-snug tracking-tight">
                {plan.items.length} {t("exercises", lang)} · {plannedRepsToday} {t("rep", lang)}
              </h2>
              <p className="line-clamp-2 text-xs leading-relaxed text-white/80">
                {milestoneEval.active.milestone[lang] || plan.milestone}
              </p>
            </div>

            <RecoveryRing
              percent={todayPct}
              size={82}
              stroke={7}
              label={lang === "ml" ? "ഇന്ന്" : "today"}
              dark
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => startSessionAt()}
              className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-white px-4 py-3.5 text-[15px] font-bold text-ink transition hover:bg-paper active:scale-[0.99]"
            >
              <IconPlay size={16} className="text-moss" />
              <span>
                {doneToday
                  ? lang === "ml"
                    ? "വീണ്ടും തുടങ്ങാം"
                    : "Start another session"
                  : t("startSession", lang)}
              </span>
            </button>
            <button
              type="button"
              onClick={() => openAnatomy(plan.items[0]?.exerciseId)}
              aria-label={lang === "ml" ? "3D ശരീരഘടന കാണുക" : "Open 3D Anatomy Guide"}
              className="flex h-[50px] items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 px-3.5 text-xs font-semibold text-white hover:bg-white/15"
            >
              <IconCube3D size={17} />
              <span>3D</span>
            </button>
          </div>

          <div className="flex items-center justify-between border-t border-white/15 pt-3 text-xs text-white/80">
            <span>
              {lang === "ml" ? "ആകെ രേഖപ്പെടുത്തിയത്" : "Recorded total"}:{" "}
              <strong className="font-bold text-white tabular-nums">
                {loading ? "..." : `${totalReps30d} ${t("rep", lang)}`}
              </strong>
            </span>
            <span className="truncate pl-2">{plan.therapistName}</span>
          </div>
        </section>
      )}

      {seniorMode && (
        <button
          type="button"
          onClick={() => setShowFullHome((v) => !v)}
          className="flex w-full items-center justify-center rounded-xl border border-line bg-white px-4 py-3 text-xs font-bold text-ink"
        >
          {showFullHome
            ? lang === "ml"
              ? "കൂടുതൽ വിവരങ്ങൾ മറയ്ക്കുക"
              : "Hide extra cards (Calm Senior view)"
            : lang === "ml"
            ? `എല്ലാ വ്യായാമങ്ങളും (${plan.items.length}) & കുടുംബ സഹായവും കാണുക`
            : `Show full exercise list (${plan.items.length}) & family tools`}
        </button>
      )}

      {(!seniorMode || showFullHome) && (
        <>
          {/* Prescribed Routine Queue */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold tracking-tight text-ink">
                {t("todayPlan", lang)}
              </h2>
              <button
                type="button"
                onClick={() => setScreen("therapist")}
                className="inline-flex items-center gap-1 text-xs font-semibold text-moss hover:underline"
              >
                <IconCalendar size={14} />
                <span>{lang === "ml" ? "4 ആഴ്ച പ്ലാൻ" : "Monthly plan"}</span>
              </button>
            </div>

            <div className="space-y-2.5">
              {plan.items.map((item, idx) => {
                const ex = itemToExercise(item, patient.affectedSide);
                const anat = EXERCISE_ANATOMY[ex.id];
                return (
                  <div
                    key={item.exerciseId}
                    className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3.5 shadow-card"
                  >
                    <button
                      type="button"
                      onClick={() => setPreview(ex)}
                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                    >
                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-xs font-extrabold text-moss tabular-nums">
                        0{idx + 1}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold text-ink">
                          {ex.name[lang]}
                        </p>
                        <p className="mt-0.5 truncate text-xs text-slate">
                          {anat.activeSummary[lang]}
                        </p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs font-semibold text-slate">
                          <span className="rounded-md bg-mossSoft px-2 py-0.5 text-moss tabular-nums">
                            {item.sets} × {item.reps} {t("rep", lang)}
                          </span>
                          <span className="tabular-nums">{ex.angle.targetAngle}°</span>
                        </div>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => openAnatomy(ex.id)}
                      aria-label={`View 3D anatomy of ${ex.name.en}`}
                      className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-ink hover:bg-mossSoft hover:text-moss"
                    >
                      <IconChevronRight size={17} />
                    </button>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Daily Calendar Reminder & Caregiver Setup Actions */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <button
              type="button"
              onClick={() => {
                downloadRehabReminderIcs(patient, plan, lang);
                setToolNotice(
                  lang === "ml"
                    ? "കലണ്ടർ റിമൈൻഡർ (.ics) ഫോണിൽ സേവ് ചെയ്തു."
                    : "Saved 3x/week calendar reminder (.ics)."
                );
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-bold text-ink hover:bg-paper"
            >
              <IconCalendar size={15} className="text-moss" />
              <span>
                {lang === "ml" ? "കലണ്ടർ റിമൈൻഡർ ചേർക്കുക" : "Add 3x/wk reminder (.ics)"}
              </span>
            </button>
            <button
              type="button"
              onClick={async () => {
                const res = await shareCaregiverChecklist(patient, lang);
                setToolNotice(
                  res === "whatsapp"
                    ? lang === "ml"
                      ? "കുടുംബാംഗത്തിന് WhatsApp സഹായം തുറന്നു."
                      : "Opened caregiver checklist in WhatsApp."
                    : lang === "ml"
                    ? "സഹായ കുറിപ്പ് പങ്കിട്ടു."
                    : "Caregiver setup guide shared."
                );
              }}
              className="flex items-center justify-center gap-2 rounded-xl border border-line bg-white px-3 py-2.5 text-xs font-bold text-ink hover:bg-paper"
            >
              <IconShare size={15} className="text-moss" />
              <span>
                {lang === "ml" ? "കുടുംബ സഹായ ഗൈഡ്" : "Caregiver setup guide"}
              </span>
            </button>
          </div>
          {toolNotice && (
            <p className="text-center text-xs font-semibold text-moss">{toolNotice}</p>
          )}

          {/* Family Voice Encouragement Recorder & Player */}
          {patient.id && (
            <FamilyVoiceCard patientId={patient.id} lang={lang} mode="manage" />
          )}

          {/* Clinical Safety Rule */}
          <Card className="!p-4">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-crimsonSoft text-crimson">
                <IconShield size={16} />
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">
                  {lang === "ml"
                    ? "സുരക്ഷിത വ്യായാമ നിർദ്ദേശം (Maheshwari 7th Ed.)"
                    : "Clinical safety rule (Maheshwari 7th Ed.)"}
                </p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate">
                  {lang === "ml"
                    ? "വളരെ പതുക്കെ, സ്വന്തം നിയന്ത്രണത്തിൽ മാത്രം ചലിപ്പിക്കുക. ഒടിഞ്ഞ സന്ധികളിൽ തിരുമ്മുകയോ ബലമായി വലിക്കുകയോ ചെയ്യരുത്."
                    : "Move very slowly within pain-free active range. Never massage or forcefully stretch a stiff post-fracture joint."}
                </p>
              </div>
            </div>
          </Card>

          <InstallBanner lang={lang} />
        </>
      )}

      {/* Quick 3D Preview Native Dialog Sheet */}
      <Sheet
        open={!!preview}
        onClose={() => setPreview(null)}
        title={preview?.name[lang]}
        lang={lang}
      >
        {preview && (
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold text-moss">
                  {EXERCISE_ANATOMY[preview.id].regionLabel[lang]}
                </p>
                <h3 className="text-xl font-extrabold tracking-tight text-ink">
                  {preview.name[lang]}
                </h3>
              </div>
              <span className="shrink-0 rounded-lg bg-mossSoft px-2.5 py-1 text-xs font-bold text-moss tabular-nums">
                {preview.angle.targetAngle}°
              </span>
            </div>

            <Demo3D exercise={preview} height={320} lang={lang} />

            <div className="space-y-2 rounded-2xl border border-line bg-white p-4">
              <div className="flex items-start gap-2.5">
                <IconBone size={16} className="mt-0.5 shrink-0 text-slate" />
                <p className="text-xs leading-relaxed text-slate">
                  <strong className="text-ink">
                    {lang === "ml" ? "എല്ലുകൾ: " : "Bones: "}
                  </strong>
                  {EXERCISE_ANATOMY[preview.id].clinical.bones[lang]}
                </p>
              </div>
              <p className="text-xs leading-relaxed text-crimson">
                <strong>{lang === "ml" ? "ശ്രദ്ധിക്കുക: " : "Precaution: "}</strong>
                {EXERCISE_ANATOMY[preview.id].clinical.precaution[lang]}
              </p>
            </div>

            {!isImmobilized && (
              <BigButton
                onClick={() => {
                  const id = preview.id;
                  setPreview(null);
                  startSessionAt(id);
                }}
              >
                <IconPlay size={16} />
                <span>
                  {lang === "ml" ? "ഈ വ്യായാമം തുടങ്ങാം" : "Practice this exercise"}
                </span>
              </BigButton>
            )}
          </div>
        )}
      </Sheet>
    </main>
  );
}

export { EXERCISES };
