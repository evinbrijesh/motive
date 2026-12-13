import { useEffect, useMemo, useRef, useState } from "react";
import { BigButton, Card, FormField, LangToggle, t } from "../components/ui";
import { MilestoneJourney } from "../components/MilestoneJourney";
import {
  IconCheck,
  IconLock,
  IconLogOut,
  IconMail,
  IconMinus,
  IconPlus,
  IconShare,
  IconShield,
  IconUnlock,
} from "../components/Icons";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import {
  buildMonthlyPlan,
  EXERCISES,
} from "../data/exercises";
import {
  db,
  linkCaseTherapist,
  saveTherapistNote,
  sessionsFor,
  updateCasePhase,
} from "../lib/db";
import { evaluateMilestones } from "../lib/milestones";
import { shareReport } from "../lib/report";
import { useApp } from "../store";
import type { ExerciseId, MonthlyWeekPlan, PlanItem, RehabPhase, Session } from "../types";

export function Therapist() {
  const {
    account,
    cases,
    patient,
    plan,
    lang,
    setLang,
    setPlan,
    selectCase,
    refreshCases,
    signOut,
  } = useApp();

  const isPhysio = account?.role === "physiotherapist";

  const [selectedWeek, setSelectedWeek] = useState<1 | 2 | 3 | 4>(plan?.activeWeek ?? 1);
  const [weeklySchedule, setWeeklySchedule] = useState<MonthlyWeekPlan[]>(
    plan?.weeklySchedule ?? []
  );
  const [items, setItems] = useState<PlanItem[]>(plan?.items ?? []);
  const [milestone, setMilestone] = useState(plan?.milestone ?? "");
  const [encouragementNote, setEncouragementNote] = useState(
    patient?.therapistNote ?? ""
  );
  const [sessions, setSessions] = useState<Session[]>([]);
  const [saved, setSaved] = useState(false);
  const [pendingRegionPreset, setPendingRegionPreset] = useState<"hip" | "arm" | null>(null);
  const justSavedPlanIdRef = useRef<number | undefined>(undefined);

  // Patient-side therapist Gmail & phone connector
  const [therapistEmailInput, setTherapistEmailInput] = useState(
    patient?.therapistEmail ?? ""
  );
  const [therapistNameInput, setTherapistNameInput] = useState(
    patient?.therapistName ?? ""
  );
  const [therapistPhoneInput, setTherapistPhoneInput] = useState(
    patient?.therapistPhone ?? ""
  );
  const [linkedNotice, setLinkedNotice] = useState("");
  const [showAddPicker, setShowAddPicker] = useState(false);

  useEffect(() => {
    if (!plan) return;
    const wk = plan.activeWeek ?? 1;
    setSelectedWeek(wk);
    setWeeklySchedule(plan.weeklySchedule ?? []);
    const weekData = plan.weeklySchedule?.find((w) => w.week === wk);
    setItems(weekData ? weekData.items : plan.items);
    setMilestone(weekData ? weekData.milestone[lang] : plan.milestone);
    if (plan.id !== justSavedPlanIdRef.current) {
      setSaved(false);
    }
  }, [plan, lang]);

  useEffect(() => {
    setTherapistEmailInput(patient?.therapistEmail ?? "");
    setTherapistNameInput(patient?.therapistName ?? "");
    setTherapistPhoneInput(patient?.therapistPhone ?? "");
    setEncouragementNote(patient?.therapistNote ?? "");
    setPendingRegionPreset(null);
    setLinkedNotice("");
  }, [
    patient?.id,
    patient?.therapistEmail,
    patient?.therapistName,
    patient?.therapistPhone,
    patient?.therapistNote,
  ]);

  useEffect(() => {
    if (patient?.id) void sessionsFor(patient.id, 365).then(setSessions);
    else setSessions([]);
  }, [patient?.id]);

  const milestoneEval = useMemo(
    () => (plan ? evaluateMilestones(plan, sessions) : null),
    [plan, sessions]
  );

  // Empty state for physiotherapist with no connected patient cases yet
  if (isPhysio && (!patient || !plan)) {
    return (
      <main className="mx-auto max-w-[440px] space-y-5 px-4 pb-28 pt-5">
        <header className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink">
              {account?.name}
            </h1>
            <p className="truncate text-xs text-slate">{account?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <LangToggle lang={lang} onChange={setLang} />
            <button
              type="button"
              onClick={signOut}
              aria-label={t("signOut", lang)}
              className="flex h-10 items-center gap-1.5 rounded-xl border border-line bg-white px-3 text-xs font-semibold text-ink"
            >
              <IconLogOut size={15} />
              <span>{t("signOut", lang)}</span>
            </button>
          </div>
        </header>

        <Card className="space-y-3 py-8 text-center">
          <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-mossSoft text-moss">
            <IconMail size={20} />
          </div>
          <h2 className="text-lg font-bold text-ink">
            {lang === "ml"
              ? "കണക്റ്റ് ചെയ്ത രോഗികൾ ഒന്നുമില്ല"
              : "No connected patient cases yet"}
          </h2>
          <p className="text-sm leading-relaxed text-slate">
            {lang === "ml"
              ? `രോഗി പുതിയ കേസ് തുടങ്ങുമ്പോൾ നിങ്ങളുടെ ജിമെയിൽ (${account?.email}) നൽകിയാൽ ആ കേസ് ഇവിടെ ലഭിക്കും.`
              : `Ask your patient to enter your Gmail (${account?.email}) when starting or linking their case, and it will appear here automatically.`}
          </p>
          <BigButton variant="ghost" onClick={() => void refreshCases()}>
            {lang === "ml" ? "വീണ്ടും പരിശോധിക്കുക" : "Refresh cases"}
          </BigButton>
        </Card>
      </main>
    );
  }

  if (!patient || !plan) return null;

  const switchWeek = (wk: 1 | 2 | 3 | 4) => {
    const syncedSchedule = weeklySchedule.map((w) =>
      w.week === selectedWeek
        ? { ...w, items, milestone: { ...w.milestone, [lang]: milestone } }
        : w
    );
    setWeeklySchedule(syncedSchedule);
    setSelectedWeek(wk);
    setPendingRegionPreset(null);
    setSaved(false);
    const found = syncedSchedule.find((w) => w.week === wk);
    if (found) {
      setItems(found.items);
      setMilestone(found.milestone[lang]);
    }
  };

  const updateItem = (i: number, patch: Partial<PlanItem>) => {
    setSaved(false);
    setItems((prev) => prev.map((it, idx) => (idx === i ? { ...it, ...patch } : it)));
  };

  const toggleExerciseInWeek = (exId: ExerciseId) => {
    setSaved(false);
    setItems((prev) => {
      if (prev.some((p) => p.exerciseId === exId)) {
        return prev.length > 1 ? prev.filter((p) => p.exerciseId !== exId) : prev;
      }
      const ex = EXERCISES[exId];
      return [...prev, { exerciseId: exId, reps: ex.defaultReps, sets: ex.sets }];
    });
  };

  const applyPreset = (kind: "hip" | "arm") => {
    setSaved(false);
    const targetLimb = kind === "arm" ? "arm" : "leg";
    const generated = buildMonthlyPlan(
      kind === "hip" ? "hip_fracture" : "elbow_rehab",
      lang
    );
    const weekTemplate =
      generated.weeklySchedule.find((w) => w.week === selectedWeek) ??
      generated.weeklySchedule[0];

    const hasOtherRegionWeeks = weeklySchedule.some(
      (w) =>
        w.week !== selectedWeek &&
        w.items.some((i) => EXERCISE_ANATOMY[i.exerciseId].limb !== targetLimb)
    );

    setItems(weekTemplate.items);
    setMilestone(weekTemplate.milestone[lang]);
    setWeeklySchedule((prev) =>
      prev.length
        ? prev.map((w) => (w.week === selectedWeek ? weekTemplate : w))
        : generated.weeklySchedule
    );
    setPendingRegionPreset(hasOtherRegionWeeks ? kind : null);
  };

  const rebuildAllWeeks = (kind: "hip" | "arm") => {
    setSaved(false);
    const generated = buildMonthlyPlan(
      kind === "hip" ? "hip_fracture" : "elbow_rehab",
      lang
    );
    const weekTemplate =
      generated.weeklySchedule.find((w) => w.week === selectedWeek) ??
      generated.weeklySchedule[0];
    setWeeklySchedule(generated.weeklySchedule);
    setItems(weekTemplate.items);
    setMilestone(weekTemplate.milestone[lang]);
    setPendingRegionPreset(null);
  };

  const handlePhaseChange = async (nextPhase: RehabPhase) => {
    if (!patient.id) return;
    await updateCasePhase(patient.id, nextPhase);
    await refreshCases();
  };

  const savePlan = async () => {
    if (!patient.id) return;
    const updatedSchedule = weeklySchedule.length
      ? weeklySchedule.map((w) =>
          w.week === selectedWeek
            ? {
                ...w,
                items,
                milestone: { ...w.milestone, [lang]: milestone },
              }
            : w
        )
      : undefined;

    const next = {
      ...plan,
      id: undefined,
      therapistName: account?.name || plan.therapistName,
      therapistEmail: account?.email || plan.therapistEmail,
      createdAt: Date.now(),
      activeWeek: selectedWeek,
      weeklySchedule: updatedSchedule,
      items,
      milestone,
      reviewAt: Date.now() + 7 * 864e5,
    };
    const id = await db.plans.add(next);
    justSavedPlanIdRef.current = id;
    setPlan({ ...next, id });
    if (updatedSchedule) setWeeklySchedule(updatedSchedule);
    await saveTherapistNote(patient.id, encouragementNote);
    await refreshCases();
    setSaved(true);
  };

  const handleLinkTherapist = async () => {
    if (!patient.id) return;
    const clean = therapistEmailInput.trim().toLowerCase();
    if (!clean.includes("@")) {
      setLinkedNotice(lang === "ml" ? "ശരിയായ ജിമെയിൽ നൽകുക." : "Enter a valid Gmail address.");
      return;
    }
    await linkCaseTherapist(
      patient.id,
      clean,
      therapistNameInput,
      therapistPhoneInput
    );
    await refreshCases();
    setLinkedNotice(
      lang === "ml"
        ? `ഫിസിയോ (${clean}) വിവരങ്ങൾ സേവ് ചെയ്തു.`
        : `Saved therapist contact (${clean}).`
    );
  };

  const isArmPlan = items.some((i) => EXERCISE_ANATOMY[i.exerciseId].limb === "arm");

  return (
    <main className="mx-auto max-w-[440px] space-y-4 px-4 pb-28 pt-5">
      <header className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink">
            {isPhysio
              ? lang === "ml"
                ? "ഫിസിയോതെറാപ്പിസ്റ്റ് പോർട്ടൽ"
                : "Physiotherapist portal"
              : lang === "ml"
              ? "പ്രതിമാസ ചികിത്സാ പ്ലാൻ"
              : "Monthly care plan"}
          </h1>
          <p className="mt-0.5 truncate text-xs text-slate">
            {isPhysio
              ? `${account?.name} · ${account?.email}`
              : `${patient.name} · ${plan.therapistName}`}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <LangToggle lang={lang} onChange={setLang} />
          <button
            type="button"
            onClick={signOut}
            aria-label={t("signOut", lang)}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-ink hover:bg-paper"
          >
            <IconLogOut size={17} />
          </button>
        </div>
      </header>

      {/* Physiotherapist: Patient Case Selector */}
      {isPhysio && (
        <div className="space-y-2">
          <p className="text-xs font-bold text-slate">
            {lang === "ml"
              ? `ബന്ധിപ്പിച്ച രോഗികൾ (${cases.length})`
              : `Connected patient cases (${cases.length})`}
          </p>
          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            {cases.map((c) => {
              const active = c.id === patient.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void selectCase(c)}
                  className={`shrink-0 rounded-xl border px-3.5 py-2 text-left text-xs transition ${
                    active
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-white text-ink hover:border-fieldLine"
                  }`}
                >
                  <span className="block font-bold">{c.name}</span>
                  <span
                    className={`block text-[11px] ${
                      active ? "text-white/75" : "text-slate"
                    }`}
                  >
                    {c.condition.split(" - ")[0]} · {c.phase}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Clinical Phase Control (Mobilization vs Immobilization Safety Gate) */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-bold text-ink">
              {lang === "ml" ? "ചികിത്സാ ഘട്ടം" : "Clinical rehabilitation phase"}
            </h2>
            <p className="text-xs text-slate">
              {patient.phase === "immobilization"
                ? lang === "ml"
                  ? "ഇപ്പോൾ ഇമ്മൊബിലൈസേഷൻ ലോക്കിലാണ്."
                  : "Currently locked in immobilization."
                : lang === "ml"
                ? "മൊബിലൈസേഷൻ ഘട്ടം സജീവമാണ്."
                : "Cleared for active mobilization."}
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold ${
              patient.phase === "immobilization"
                ? "bg-crimsonSoft text-crimson"
                : "bg-mossSoft text-moss"
            }`}
          >
            {patient.phase === "immobilization" ? (
              <IconLock size={13} />
            ) : (
              <IconUnlock size={13} />
            )}
            <span>
              {patient.phase === "immobilization" ? "Immobilization" : "Mobilization"}
            </span>
          </span>
        </div>

        {isPhysio ? (
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              aria-pressed={patient.phase === "immobilization"}
              onClick={() => void handlePhaseChange("immobilization")}
              className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                patient.phase === "immobilization"
                  ? "border-crimson bg-crimson text-white"
                  : "border-line bg-paper text-ink"
              }`}
            >
              {lang === "ml" ? "ഇമ്മൊബിലൈസ് (Lock)" : "Hold: Immobilization"}
            </button>
            <button
              type="button"
              aria-pressed={patient.phase === "mobilization"}
              onClick={() => void handlePhaseChange("mobilization")}
              className={`rounded-xl border py-2.5 text-xs font-bold transition ${
                patient.phase === "mobilization"
                  ? "border-moss bg-moss text-white"
                  : "border-line bg-paper text-ink"
              }`}
            >
              {lang === "ml" ? "മൊബിലൈസ് (Clear)" : "Clear: Mobilization"}
            </button>
          </div>
        ) : (
          <p className="rounded-xl border border-line bg-paper p-3 text-xs leading-relaxed text-slate">
            {lang === "ml"
              ? "ചികിത്സാ ഘട്ടവും വ്യായാമങ്ങളും മാറ്റാൻ ഫിസിയോതെറാപ്പിസ്റ്റ് അവരുടെ അക്കൗണ്ടിൽ പ്രവേശിക്കണം."
              : "Only your connected physiotherapist can switch clinical phase or prescribe exercises."}
          </p>
        )}
      </Card>

      {/* Uploaded Medical Discharge / Prescription Document */}
      {patient.medicalDoc && (
        <Card className="space-y-2.5 !p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-bold text-ink">
              {lang === "ml" ? "അപ്‌ലോഡ് ചെയ്ത മെഡിക്കൽ രേഖ" : "Attached medical record"}
            </h2>
            <span className="text-[11px] font-medium text-slate">
              {new Date(patient.medicalDoc.uploadedAt).toLocaleDateString()}
            </span>
          </div>
          <p className="text-xs font-semibold text-moss">{patient.medicalDoc.name}</p>
          {patient.medicalDoc.dataUrl?.startsWith("data:image/") && (
            <img
              src={patient.medicalDoc.dataUrl}
              alt={patient.medicalDoc.name}
              className="max-h-48 w-full rounded-xl border border-line bg-paper object-contain"
            />
          )}
          {patient.medicalDoc.summaryText && (
            <p className="line-clamp-4 whitespace-pre-line rounded-xl border border-line bg-paper p-3 text-xs leading-relaxed text-slate">
              {patient.medicalDoc.summaryText}
            </p>
          )}
        </Card>
      )}

      {/* Patient-side: Connect or Update Physiotherapist Gmail & Phone */}
      {!isPhysio && (
        <Card className="space-y-3">
          <h2 className="text-sm font-bold text-ink">
            {lang === "ml" ? "ഫിസിയോതെറാപ്പിസ്റ്റിനെ ബന്ധിപ്പിക്കുക" : "Connected physiotherapist"}
          </h2>
          <FormField
            htmlFor="link-physio-email"
            label={t("emailLabel", lang)}
          >
            <input
              id="link-physio-email"
              type="email"
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              value={therapistEmailInput}
              onChange={(e) => setTherapistEmailInput(e.target.value)}
              placeholder="physio@gmail.com"
              className="w-full rounded-xl border border-fieldLine bg-white px-3.5 py-2.5 text-sm text-ink focus:border-moss focus:outline-none"
            />
          </FormField>
          <FormField
            htmlFor="link-physio-name"
            label={t("therapist", lang)}
          >
            <input
              id="link-physio-name"
              type="text"
              value={therapistNameInput}
              onChange={(e) => setTherapistNameInput(e.target.value)}
              placeholder="Doctor or clinic name"
              className="w-full rounded-xl border border-fieldLine bg-white px-3.5 py-2.5 text-sm text-ink focus:border-moss focus:outline-none"
            />
          </FormField>
          <FormField
            htmlFor="link-physio-phone"
            label={
              lang === "ml"
                ? "ഫോൺ നമ്പർ (അടിയന്തര കോളിനായി)"
                : "Clinic / physiotherapist phone"
            }
          >
            <input
              id="link-physio-phone"
              type="tel"
              inputMode="tel"
              value={therapistPhoneInput}
              onChange={(e) => setTherapistPhoneInput(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full rounded-xl border border-fieldLine bg-white px-3.5 py-2.5 text-sm text-ink focus:border-moss focus:outline-none"
            />
          </FormField>
          <BigButton variant="ghost" onClick={() => void handleLinkTherapist()}>
            <IconMail size={16} />
            <span>{lang === "ml" ? "വിവരങ്ങൾ അപ്ഡേറ്റ് ചെയ്യുക" : "Save therapist contact"}</span>
          </BigButton>
          {linkedNotice && (
            <p className="text-xs font-semibold text-moss">{linkedNotice}</p>
          )}
        </Card>
      )}

      {/* 4-Week Monthly Planner Tabs */}
      <div className="space-y-2">
        <div className="grid grid-cols-4 gap-1.5 rounded-xl border border-line bg-white p-1">
          {([1, 2, 3, 4] as const).map((wk) => {
            const active = selectedWeek === wk;
            const wkState = milestoneEval?.weeks.find((w) => w.week === wk);
            const badgeText =
              wkState?.status === "completed"
                ? lang === "ml"
                  ? "പൂർണം"
                  : "Done"
                : wkState?.status === "ready_to_advance"
                ? lang === "ml"
                  ? "തയ്യാർ"
                  : "Ready"
                : wkState?.status === "active"
                ? lang === "ml"
                  ? "സജീവം"
                  : "Active"
                : lang === "ml"
                ? "ലോക്ക്"
                : "Locked";
            const badgeCls = active
              ? wkState?.status === "completed" || wkState?.status === "ready_to_advance"
                ? "text-emerald-300"
                : "text-white/75"
              : wkState?.status === "completed" || wkState?.status === "ready_to_advance"
              ? "text-moss"
              : wkState?.status === "active"
              ? "text-amber"
              : "text-slate/70";
            return (
              <button
                key={wk}
                type="button"
                onClick={() => switchWeek(wk)}
                className={`flex flex-col items-center justify-center rounded-lg py-1.5 text-xs font-bold transition ${
                  active ? "bg-ink text-white" : "text-slate hover:text-ink"
                }`}
              >
                <span>{lang === "ml" ? `ആഴ്ച ${wk}` : `Week ${wk}`}</span>
                <span className={`mt-0.5 text-[10px] font-semibold leading-none ${badgeCls}`}>
                  {badgeText}
                </span>
              </button>
            );
          })}
        </div>
        {weeklySchedule.find((w) => w.week === selectedWeek) && (
          <p className="px-1 text-xs font-semibold text-moss">
            {weeklySchedule.find((w) => w.week === selectedWeek)?.focus[lang]}
          </p>
        )}
      </div>

      {/* Physio-only: Protocol Presets & Exercise Library Picker */}
      {isPhysio && (
        <Card className="space-y-3 !p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs font-bold text-ink">
              {lang === "ml" ? "പ്രോട്ടോക്കോൾ ടെംപ്ലേറ്റുകൾ" : "Protocol presets"}
            </p>
            <button
              type="button"
              onClick={() => setShowAddPicker((v) => !v)}
              className="text-xs font-bold text-moss underline underline-offset-2"
            >
              {showAddPicker
                ? lang === "ml"
                  ? "ലിസ്റ്റ് അടയ്ക്കുക"
                  : "Hide library"
                : lang === "ml"
                ? "+ വ്യായാമങ്ങൾ ചേർക്കുക"
                : "+ Edit exercise list"}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => applyPreset("hip")}
              className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                !isArmPlan
                  ? "border-moss bg-moss text-white"
                  : "border-line bg-paper text-ink"
              }`}
            >
              {lang === "ml" ? "ഇടുപ്പ് / കാൽ" : "Hip / Knee / Leg"}
            </button>
            <button
              type="button"
              onClick={() => applyPreset("arm")}
              className={`rounded-xl border px-3 py-2.5 text-xs font-bold transition ${
                isArmPlan
                  ? "border-moss bg-moss text-white"
                  : "border-line bg-paper text-ink"
              }`}
            >
              {lang === "ml" ? "തോൾ / കൈ" : "Arm / Elbow / Wrist"}
            </button>
          </div>

          {pendingRegionPreset && (
            <div className="space-y-2 rounded-xl border border-moss/25 bg-mossSoft/65 p-3">
              <p className="text-xs font-semibold text-ink">
                {lang === "ml"
                  ? `മറ്റു ആഴ്ചകളിലും ${pendingRegionPreset === "arm" ? "തോൾ / കൈ" : "ഇടുപ്പ് / കാൽ"} പ്രോട്ടോക്കോൾ ബാധകമാക്കണോ?`
                  : `Switch all 4 weeks (Weeks 1 to 4) to the ${
                      pendingRegionPreset === "arm" ? "Arm / Elbow / Wrist" : "Hip / Knee / Leg"
                    } plan?`}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => rebuildAllWeeks(pendingRegionPreset)}
                  className="rounded-lg bg-moss px-3 py-1.5 text-xs font-bold text-white"
                >
                  {lang === "ml" ? "4 ആഴ്ചയും മാറ്റുക" : "Rebuild all 4 weeks"}
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRegionPreset(null)}
                  className="rounded-lg border border-line bg-white px-3 py-1.5 text-xs font-semibold text-slate"
                >
                  {lang === "ml" ? `ആഴ്ച ${selectedWeek} മാത്രം` : `Keep Week ${selectedWeek} only`}
                </button>
              </div>
            </div>
          )}

          {showAddPicker && (
            <div className="grid grid-cols-1 gap-1.5 border-t border-line pt-3">
              {(Object.keys(EXERCISES) as ExerciseId[]).map((exId) => {
                const included = items.some((i) => i.exerciseId === exId);
                return (
                  <button
                    key={exId}
                    type="button"
                    aria-pressed={included}
                    onClick={() => toggleExerciseInWeek(exId)}
                    className={`flex items-center justify-between rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      included
                        ? "border-moss bg-mossSoft text-moss"
                        : "border-line bg-paper text-slate hover:text-ink"
                    }`}
                  >
                    <span>{EXERCISES[exId].name[lang]}</span>
                    <span>{included ? "Included" : "Add"}</span>
                  </button>
                );
              })}
            </div>
          )}
        </Card>
      )}

      {/* Exercise Plan Cards */}
      <div className="space-y-3">
        {items.map((item, i) => {
          const ex = EXERCISES[item.exerciseId];
          const anat = EXERCISE_ANATOMY[item.exerciseId];
          const angleVal = item.targetAngle ?? ex.angle.targetAngle;

          return (
            <Card key={item.exerciseId} className="space-y-3 !p-4">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[15px] font-bold text-ink">
                    {ex.name[lang]}
                  </p>
                  <p className="text-xs text-slate">{anat.activeSummary[lang]}</p>
                </div>
                <span className="shrink-0 rounded-lg border border-line bg-paper px-2.5 py-1 text-xs font-bold text-slate tabular-nums">
                  {lang === "ml" ? "പരിധി" : "Max"} {ex.angle.safeLimit}°
                </span>
              </div>

              {isPhysio ? (
                <div className="grid grid-cols-3 gap-2">
                  <Stepper
                    label={t("set", lang)}
                    value={item.sets}
                    min={1}
                    max={6}
                    step={1}
                    onChange={(v) => updateItem(i, { sets: v })}
                  />
                  <Stepper
                    label={t("rep", lang)}
                    value={item.reps}
                    min={3}
                    max={30}
                    step={1}
                    onChange={(v) => updateItem(i, { reps: v })}
                  />
                  <Stepper
                    label={lang === "ml" ? "കോൺ°" : "Angle°"}
                    value={angleVal}
                    min={5}
                    max={Math.max(angleVal, ex.angle.safeLimit || 120)}
                    step={5}
                    onChange={(v) => updateItem(i, { targetAngle: v })}
                  />
                </div>
              ) : (
                <div className="flex items-center gap-3 text-xs font-semibold text-ink">
                  <span className="rounded-lg bg-mossSoft px-2.5 py-1 text-moss tabular-nums">
                    {item.sets} × {item.reps} {t("rep", lang)}
                  </span>
                  <span className="rounded-lg bg-paper px-2.5 py-1 text-slate tabular-nums">
                    {lang === "ml" ? "ലക്ഷ്യം" : "Target"} {angleVal}°
                  </span>
                </div>
              )}
            </Card>
          );
        })}
      </div>

      {/* Milestone Note */}
      <Card className="!p-4">
        <FormField htmlFor="week-milestone" label={t("milestone", lang)}>
          {isPhysio ? (
            <input
              id="week-milestone"
              type="text"
              value={milestone}
              onChange={(e) => {
                setSaved(false);
                setMilestone(e.target.value);
              }}
              className="w-full rounded-xl border border-fieldLine bg-white px-3.5 py-2.5 text-sm font-medium text-ink focus:border-moss focus:outline-none"
            />
          ) : (
            <p id="week-milestone" className="text-sm font-medium text-ink">
              {milestone}
            </p>
          )}
        </FormField>
      </Card>

      {/* Physiotherapist Encouragement Note to Patient */}
      <Card className="!p-4">
        <FormField
          htmlFor="physio-encouragement"
          label={
            lang === "ml"
              ? "രോഗിക്കുള്ള പ്രോത്സാഹന കുറിപ്പ് (ഹോം പേജിൽ കാണും)"
              : "Encouragement note to patient (shown on Home)"
          }
        >
          {isPhysio ? (
            <textarea
              id="physio-encouragement"
              rows={3}
              value={encouragementNote}
              onChange={(e) => {
                setSaved(false);
                setEncouragementNote(e.target.value);
              }}
              placeholder={
                lang === "ml"
                  ? "ഉദാ: ഈ ആഴ്ച വളരെ നന്നായി ചെയ്തു, പതുക്കെ തുടരുക."
                  : "e.g. Great knee bend this week, stay slow and steady on heel slides."
              }
              className="w-full rounded-xl border border-fieldLine bg-white px-3.5 py-2.5 text-sm font-medium text-ink focus:border-moss focus:outline-none"
            />
          ) : (
            <p id="physio-encouragement" className="text-sm font-medium text-ink">
              {patient.therapistNote ||
                (lang === "ml"
                  ? "ഫിസിയോതെറാപ്പിസ്റ്റ് ഇതുവരെ പ്രത്യേക കുറിപ്പ് ചേർത്തിട്ടില്ല."
                  : "No personal note from your physiotherapist yet.")}
            </p>
          )}
        </FormField>
      </Card>

      {isPhysio && (
        <BigButton onClick={() => void savePlan()}>
          {saved ? (
            <>
              <IconCheck size={17} />
              <span>
                {lang === "ml"
                  ? `ആഴ്ച ${selectedWeek} പ്ലാൻ സേവ് ചെയ്തു`
                  : `Saved & activated Week ${selectedWeek}`}
              </span>
            </>
          ) : (
            <span>
              {lang === "ml"
                ? `ആഴ്ച ${selectedWeek} പ്ലാൻ സേവ് ചെയ്യുക`
                : `Save & activate Week ${selectedWeek}`}
            </span>
          )}
        </BigButton>
      )}

      {/* Milestone & Clinical Proof Overview */}
      <MilestoneJourney
        plan={plan}
        sessions={sessions}
        lang={lang}
        isImmobilized={patient.phase === "immobilization"}
      />

      {/* Recent Pain & Red-Flag Clinical Alerts */}
      {(() => {
        const flagged = [...sessions]
          .reverse()
          .filter((s) => s.redFlag || s.note)
          .slice(0, 3);
        if (!flagged.length) return null;
        return (
          <Card className="space-y-2 border-crimson/30 bg-crimsonSoft/45 !p-4">
            <div className="flex items-center gap-2 text-crimson">
              <IconShield size={16} />
              <h2 className="text-sm font-extrabold">
                {lang === "ml"
                  ? `സുരക്ഷാ മുന്നറിയിപ്പുകളും വേദന കുറിപ്പുകളും (${flagged.length})`
                  : `Safety & pain alerts (${flagged.length})`}
              </h2>
            </div>
            <ul className="space-y-1.5">
              {flagged.map((s) => (
                <li
                  key={s.id ?? s.startedAt}
                  className="rounded-xl border border-crimson/20 bg-white px-3 py-2 text-xs text-ink"
                >
                  <span className="font-bold">
                    {new Date(s.startedAt).toLocaleDateString()} · Pain {s.painBefore} -&gt;{" "}
                    {s.painAfter}/10
                  </span>
                  {s.note && <p className="mt-0.5 text-slate">{s.note}</p>}
                </li>
              ))}
            </ul>
          </Card>
        );
      })()}

      <BigButton
        variant="ghost"
        onClick={() => void shareReport(patient, plan, sessions)}
      >
        <IconShare size={17} />
        <span>{t("savePdf", lang)}</span>
      </BigButton>

      <p className="text-center text-xs text-slate">
        {sessions.length}{" "}
        {lang === "ml"
          ? "സെഷനുകൾ ഇതുവരെ രേഖപ്പെടുത്തി"
          : "sessions recorded in this case"}
      </p>
    </main>
  );
}

function Stepper({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <div className="rounded-xl border border-line bg-paper p-2 text-center">
      <span className="block text-[11px] font-bold text-slate">{label}</span>
      <div className="mt-1 flex items-center justify-between gap-1">
        <button
          type="button"
          onClick={() => onChange(Math.max(min, value - step))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-paper"
          aria-label={`Decrease ${label}`}
        >
          <IconMinus size={13} />
        </button>
        <span className="text-sm font-extrabold tabular-nums text-ink">{value}</span>
        <button
          type="button"
          onClick={() => onChange(Math.min(max, value + step))}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line bg-white text-ink hover:bg-paper"
          aria-label={`Increase ${label}`}
        >
          <IconPlus size={13} />
        </button>
      </div>
    </div>
  );
}
