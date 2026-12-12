import { useEffect, useMemo, useState } from "react";
import { Demo3D } from "../components/Demo3D";
import { BigButton, Card, LangToggle } from "../components/ui";
import { IconBone, IconPlay, IconShield, IconSpeaker } from "../components/Icons";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import { EXERCISES, itemToExercise } from "../data/exercises";
import { speak } from "../lib/voice";
import { useApp } from "../store";
import type { ExerciseId } from "../types";

type FilterGroup = "plan" | "leg" | "arm";

export function Anatomy() {
  const { account, patient, plan, lang, setLang, focusExerciseId, startSessionAt } = useApp();

  const planIds = useMemo(
    () => (plan ? plan.items.map((i) => i.exerciseId) : ([] as ExerciseId[])),
    [plan]
  );

  const [filter, setFilter] = useState<FilterGroup>(planIds.length ? "plan" : "leg");
  const [selectedId, setSelectedId] = useState<ExerciseId>(
    focusExerciseId ?? planIds[0] ?? "seated_knee_extension"
  );

  useEffect(() => {
    if (focusExerciseId) {
      setSelectedId(focusExerciseId);
      if (planIds.includes(focusExerciseId)) setFilter("plan");
      else setFilter(EXERCISE_ANATOMY[focusExerciseId].limb);
    }
  }, [focusExerciseId, planIds]);

  const listIds = useMemo(() => {
    const all = Object.keys(EXERCISES) as ExerciseId[];
    if (filter === "plan" && planIds.length) return planIds;
    if (filter === "plan") return all;
    return all.filter((id) => EXERCISE_ANATOMY[id].limb === filter);
  }, [filter, planIds]);

  useEffect(() => {
    if (!listIds.includes(selectedId) && listIds[0]) {
      setSelectedId(listIds[0]);
    }
  }, [listIds, selectedId]);

  const planItem = plan?.items.find((i) => i.exerciseId === selectedId);
  const exercise = planItem
    ? itemToExercise(planItem, patient?.affectedSide)
    : patient
    ? { ...EXERCISES[selectedId], side: patient.affectedSide }
    : EXERCISES[selectedId];
  const anatomy = EXERCISE_ANATOMY[selectedId];

  const rehabBadge =
    anatomy.rehabMode === "isometric"
      ? { ml: "സ്റ്റാറ്റിക് / ഐസോമെട്രിക്", en: "Static / Isometric" }
      : anatomy.rehabMode === "functional"
      ? { ml: "പ്രായോഗിക ഭാരം വഹിക്കൽ", en: "Functional ADL" }
      : { ml: "ആക്ടീവ് സന്ധി ചലനം", en: "Active mobilization" };

  const isImmobilized = patient?.phase === "immobilization";
  const canLaunchPractice =
    account?.role !== "physiotherapist" && Boolean(patient) && !isImmobilized;

  return (
    <main className="mx-auto max-w-[440px] space-y-4 px-4 pb-28 pt-5">
      <header className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h1 className="truncate text-2xl font-extrabold tracking-tight text-ink">
            {exercise.name[lang]}
          </h1>
          <p className="mt-0.5 text-xs font-medium text-slate">
            {anatomy.regionLabel[lang]}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() =>
              speak(
                `${exercise.name[lang]}. ${anatomy.painWorkNote[lang]} ${anatomy.actionNote[lang]}`,
                lang
              )
            }
            aria-label={lang === "ml" ? "വിശദീകരണം കേൾക്കുക" : "Read anatomy aloud"}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-line bg-white text-moss"
          >
            <IconSpeaker size={17} />
          </button>
          <LangToggle lang={lang} onChange={setLang} />
        </div>
      </header>

      {/* Region Group Filter */}
      <div className="grid grid-cols-3 gap-1 rounded-xl border border-line bg-white p-1 text-xs font-semibold">
        {(
          [
            { id: "plan", ml: "എന്റെ പ്ലാൻ", en: "Plan" },
            { id: "leg", ml: "ഇടുപ്പ് · കാൽ", en: "Hip & Leg" },
            { id: "arm", ml: "തോൾ · കൈ", en: "Arm & Hand" },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilter(tab.id)}
            className={`rounded-lg py-2 transition ${
              filter === tab.id ? "bg-ink text-white" : "text-slate hover:text-ink"
            }`}
          >
            {tab[lang]}
          </button>
        ))}
      </div>

      {/* Exercise Selector Pills */}
      <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
        {listIds.map((id) => {
          const active = id === selectedId;
          return (
            <button
              key={id}
              type="button"
              onClick={() => setSelectedId(id)}
              className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "border-moss bg-moss text-white"
                  : "border-line bg-white text-slate hover:text-ink"
              }`}
            >
              {EXERCISES[id].name[lang]}
            </button>
          );
        })}
      </div>

      {/* Sculpted 3D Monochrome + Crimson Stage */}
      <Demo3D key={`${selectedId}-${exercise.side}`} exercise={exercise} height={360} lang={lang} />

      {/* Active / Expected-Soreness Explanation */}
      <div className="rounded-2xl border border-crimson/20 bg-crimsonSoft p-4">
        <p className="text-xs font-bold text-crimson">
          {lang === "ml"
            ? "ചുവപ്പ് ഭാഗം: പ്രവർത്തിക്കുന്ന പേശി"
            : "Crimson zone: active working muscle"}
        </p>
        <p className="mt-1.5 text-sm font-semibold leading-snug text-ink">
          {anatomy.painWorkNote[lang]}
        </p>
        <p className="mt-1 text-xs leading-relaxed text-slate">
          {anatomy.actionNote[lang]}
        </p>
      </div>

      {/* Orthopaedic Clinical Card */}
      <Card className="space-y-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-mossSoft text-moss">
              <IconBone size={16} />
            </div>
            <div>
              <p className="text-xs font-bold text-ink">
                {lang === "ml" ? "അസ്ഥി-പേശി ഘടന" : "Orthopaedic biomechanics"}
              </p>
              <p className="text-[11px] text-slate">{anatomy.clinical.source}</p>
            </div>
          </div>
          <span className="rounded-lg bg-mossSoft px-2.5 py-1 text-[11px] font-bold text-moss">
            {rehabBadge[lang]}
          </span>
        </div>

        <dl className="grid grid-cols-1 gap-2.5 text-xs">
          <div className="rounded-xl border border-line bg-paper p-3">
            <dt className="font-bold text-slate">
              {lang === "ml" ? "ഉൾപ്പെടുന്ന എല്ലുകൾ" : "Bones and landmarks"}
            </dt>
            <dd className="mt-0.5 font-semibold text-ink">
              {anatomy.clinical.bones[lang]}
            </dd>
          </div>
          <div className="rounded-xl border border-line bg-paper p-3">
            <dt className="font-bold text-slate">
              {lang === "ml" ? "സന്ധിയും ലക്ഷ്യവും" : "Joint and rehabilitation goal"}
            </dt>
            <dd className="mt-0.5 font-medium text-ink">
              {anatomy.clinical.jointType[lang]}: {anatomy.clinical.rehabGoal[lang]}
            </dd>
          </div>
        </dl>

        <div className="flex items-start gap-2.5 rounded-xl border border-amber/20 bg-amberSoft p-3 text-xs text-amber">
          <IconShield size={16} className="mt-0.5 shrink-0" />
          <p className="font-medium leading-relaxed text-ink">
            {anatomy.clinical.precaution[lang]}
          </p>
        </div>
      </Card>

      {canLaunchPractice && (
        <BigButton onClick={() => startSessionAt(selectedId)}>
          <IconPlay size={16} />
          <span>
            {lang === "ml" ? "ഈ വ്യായാമം പരിശീലിക്കുക" : "Start guided practice"}
          </span>
        </BigButton>
      )}
    </main>
  );
}
