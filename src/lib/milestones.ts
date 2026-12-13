import { EXERCISES } from "../data/exercises";
import { db } from "./db";
import type { ExerciseId, Lang, MonthlyWeekPlan, Plan, Session } from "../types";

export type WeekStatus = "completed" | "ready_to_advance" | "active" | "locked";

export function isExtensionExercise(exerciseId: ExerciseId): boolean {
  const rule = EXERCISES[exerciseId].angle;
  return (
    Math.abs(rule.targetAngle - rule.restAngle) >= rule.tolerance &&
    rule.targetAngle < rule.restAngle
  );
}

/**
 * Excursion in degrees moved from rest toward (or past) target.
 * Handles both increasing flexion angles and decreasing extension-lag angles.
 */
export function exerciseExcursionDeg(exerciseId: ExerciseId, peakAngle: number): number {
  const rule = EXERCISES[exerciseId].angle;
  const span = Math.abs(rule.targetAngle - rule.restAngle);
  if (span < rule.tolerance) return 0;
  if (rule.targetAngle < rule.restAngle) {
    return Math.max(0, Math.round(rule.restAngle - peakAngle));
  }
  return Math.max(0, Math.round(peakAngle - rule.restAngle));
}

/**
 * Chart/UI display angle: decreasing-angle extension exercises convert raw lag
 * into upward recovery degrees (restAngle - lag) so every chart progresses upward.
 */
export function displayExerciseAngle(exerciseId: ExerciseId, rawAngle: number): number {
  const rule = EXERCISES[exerciseId].angle;
  if (isExtensionExercise(exerciseId)) {
    return Math.max(0, Math.round(rule.restAngle - rawAngle));
  }
  return Math.round(rawAngle);
}

export function displayTargetAngle(exerciseId: ExerciseId, targetOverride?: number): number {
  const rule = EXERCISES[exerciseId].angle;
  const t = targetOverride ?? rule.targetAngle;
  if (isExtensionExercise(exerciseId)) {
    return Math.max(0, Math.round(rule.restAngle - t));
  }
  return Math.round(t);
}

/** Normalized 0..1 completion ratio for one exercise log against target angle. */
export function exerciseRomRatio(
  exerciseId: ExerciseId,
  peakAngle: number,
  targetOverride?: number
): number {
  const rule = EXERCISES[exerciseId].angle;
  const target = targetOverride ?? rule.targetAngle;
  const span = Math.abs(target - rule.restAngle);
  if (span < rule.tolerance) return 1;
  const moved =
    target < rule.restAngle ? rule.restAngle - peakAngle : peakAngle - rule.restAngle;
  return Math.max(0, Math.min(1, moved / span));
}

export function computeOverallRomGain(sessions: Session[]): number {
  const firstByEx = new Map<ExerciseId, number>();
  const bestByEx = new Map<ExerciseId, number>();
  for (const s of sessions) {
    for (const l of s.logs) {
      if (l.completedReps <= 0 || l.skipped) continue;
      const rule = EXERCISES[l.exerciseId].angle;
      if (Math.abs(rule.targetAngle - rule.restAngle) < rule.tolerance) continue;
      const exc = exerciseExcursionDeg(l.exerciseId, l.peakAngle);
      if (!firstByEx.has(l.exerciseId)) firstByEx.set(l.exerciseId, exc);
      const prevBest = bestByEx.get(l.exerciseId) ?? -Infinity;
      if (exc > prevBest) bestByEx.set(l.exerciseId, exc);
    }
  }
  let maxGain = 0;
  for (const [id, first] of firstByEx.entries()) {
    const best = bestByEx.get(id) ?? first;
    maxGain = Math.max(maxGain, best - first);
  }
  return Math.max(0, Math.round(maxGain));
}

export interface WeekMilestoneState {
  week: 1 | 2 | 3 | 4;
  focus: { ml: string; en: string };
  milestone: { ml: string; en: string };
  status: WeekStatus;
  progressPct: number;
  sessionsDone: number;
  sessionsTarget: number;
  romPct: number;
  bestPeakAngle: number;
  targetAngle: number;
  painSafe: boolean;
  itemsCount: number;
}

export interface ClinicalProof {
  id: string;
  achieved: boolean;
  title: { ml: string; en: string };
  detail: { ml: string; en: string };
  metric: string;
}

export interface MilestoneEvaluation {
  activeWeek: 1 | 2 | 3 | 4;
  weeks: WeekMilestoneState[];
  active: WeekMilestoneState;
  canAdvance: boolean;
  nextWeek: (1 | 2 | 3 | 4) | null;
  overallPct: number;
  totalSessions: number;
  totalReps: number;
  romGainDeg: number;
  painTrend: "improving" | "steady" | "rising";
  proofs: ClinicalProof[];
  unlockedProofCount: number;
  healthierMessage: { ml: string; en: string };
}

/**
 * Target safe sessions required to clear a weekly clinical milestone.
 * Kept realistic for post-fracture home rehab (3 safe sessions = milestone ready).
 */
const SESSIONS_PER_WEEK_TARGET = 3;

function buildFallbackSchedule(plan: Plan): MonthlyWeekPlan[] {
  const baseItems = plan.items;
  return [
    {
      week: 1,
      focus: {
        ml: "വീക്കം കുറയ്ക്കലും സജീവ പേശി ഉണർത്തലും",
        en: "Circulation, swelling control & gentle activation",
      },
      milestone: {
        ml: plan.milestone || "വേദനയില്ലാതെ ആദ്യ ആഴ്ചയിലെ വ്യായാമങ്ങൾ പൂർത്തിയാക്കുക",
        en: plan.milestone || "Complete Week 1 exercises comfortably within pain limits",
      },
      items: baseItems,
    },
    {
      week: 2,
      focus: {
        ml: "സന്ധി ചലനപരിധി വർദ്ധിപ്പിക്കൽ",
        en: "Gradual active range-of-motion recovery",
      },
      milestone: {
        ml: "സന്ധി ചലനകോൺ മെച്ചപ്പെടുത്തുകയും സ്ഥിരമായി വ്യായാമം ചെയ്യുകയും ചെയ്യുക",
        en: "Measurable joint angle gain with steady pain control",
      },
      items: baseItems,
    },
    {
      week: 3,
      focus: {
        ml: "പേശി ബലവും നിയന്ത്രണവും",
        en: "Progressive muscle strength & functional control",
      },
      milestone: {
        ml: "ദൈനംദിന പ്രവർത്തനങ്ങൾക്ക് ആവശ്യമായ ബലം നേടുക",
        en: "Build strength and endurance for daily tasks",
      },
      items: baseItems,
    },
    {
      week: 4,
      focus: {
        ml: "സ്വതന്ത്ര ചലനവും തുടർ പരിശോധനയും",
        en: "Independent mobility & physiotherapist review",
      },
      milestone: {
        ml: "പ്രതിമാസ ലക്ഷ്യം പൂർത്തിയാക്കി ഡോക്ടറുമായി റിപ്പോർട്ട് പങ്കിടുക",
        en: "Complete 4-week recovery goal and share PDF report",
      },
      items: baseItems,
    },
  ];
}

export function evaluateMilestones(plan: Plan, sessions: Session[]): MilestoneEvaluation {
  const activeWeek: 1 | 2 | 3 | 4 = plan.activeWeek ?? 1;
  const schedule =
    plan.weeklySchedule && plan.weeklySchedule.length === 4
      ? plan.weeklySchedule
      : buildFallbackSchedule(plan);

  const safeSessions = sessions.filter((s) => !s.redFlag);
  const totalSessions = sessions.length;
  const totalReps = sessions.reduce(
    (sum, s) => sum + s.logs.reduce((acc, l) => acc + l.completedReps, 0),
    0
  );

  // Measure real ROM progression normalized per exercise (handles both flexion & extension deficit)
  const romGainDeg = computeOverallRomGain(sessions);
  const allExcursions = sessions.flatMap((s) =>
    s.logs
      .filter((l) => l.completedReps > 0 && !l.skipped)
      .map((l) => exerciseExcursionDeg(l.exerciseId, l.peakAngle))
  );
  const bestExcursionAll = allExcursions.length ? Math.max(...allExcursions) : 0;

  // Pain trend across recorded history
  const painFirst = sessions[0]?.painAfter ?? 0;
  const painLast = sessions[sessions.length - 1]?.painAfter ?? 0;
  const painTrend: "improving" | "steady" | "rising" =
    sessions.length < 2
      ? "steady"
      : painLast < painFirst
      ? "improving"
      : painLast > painFirst + 1
      ? "rising"
      : "steady";

  const weeks: WeekMilestoneState[] = schedule.map((w) => {
    const itemRatios: number[] = [];
    let weekDynamicCount = 0;
    let bestPeakAngle = 0;
    let weekTargetAngle = 0;

    for (const item of w.items) {
      const targetAngle = item.targetAngle ?? EXERCISES[item.exerciseId].angle.targetAngle;
      const rule = EXERCISES[item.exerciseId].angle;
      const isIso = Math.abs(targetAngle - rule.restAngle) < rule.tolerance;
      const itemLogs = sessions.flatMap((s) =>
        s.logs.filter((l) => l.exerciseId === item.exerciseId && l.completedReps > 0)
      );

      if (!isIso) {
        weekDynamicCount += 1;
        weekTargetAngle = Math.max(
          weekTargetAngle,
          displayTargetAngle(item.exerciseId, item.targetAngle)
        );
      }

      if (!itemLogs.length) continue;

      if (isIso) {
        const planned = itemLogs.reduce((n, l) => n + l.plannedReps, 0);
        const done = itemLogs.reduce((n, l) => n + l.completedReps, 0);
        itemRatios.push(planned > 0 ? Math.min(1, done / planned) : 0);
      } else {
        const bestForItem = itemLogs.reduce((best, l) => {
          const r = exerciseRomRatio(item.exerciseId, l.peakAngle, item.targetAngle);
          return r > best.ratio
            ? { ratio: r, disp: displayExerciseAngle(item.exerciseId, l.peakAngle) }
            : best;
        }, { ratio: 0, disp: 0 });
        bestPeakAngle = Math.max(bestPeakAngle, bestForItem.disp);
        itemRatios.push(bestForItem.ratio);
      }
    }

    const romPct = itemRatios.length
      ? Math.round((itemRatios.reduce((a, b) => a + b, 0) / itemRatios.length) * 100)
      : 0;

    if (w.week < activeWeek) {
      return {
        week: w.week,
        focus: w.focus,
        milestone: w.milestone,
        status: "completed",
        progressPct: 100,
        sessionsDone: SESSIONS_PER_WEEK_TARGET,
        sessionsTarget: SESSIONS_PER_WEEK_TARGET,
        romPct: Math.max(romPct, 100),
        bestPeakAngle: Math.max(bestPeakAngle, weekTargetAngle),
        targetAngle: weekTargetAngle,
        painSafe: true,
        itemsCount: w.items.length,
      };
    }

    if (w.week > activeWeek) {
      return {
        week: w.week,
        focus: w.focus,
        milestone: w.milestone,
        status: "locked",
        progressPct: 0,
        sessionsDone: 0,
        sessionsTarget: SESSIONS_PER_WEEK_TARGET,
        romPct: 0,
        bestPeakAngle: 0,
        targetAngle: weekTargetAngle,
        painSafe: true,
        itemsCount: w.items.length,
      };
    }

    // Active week computation: credit safe sessions logged beyond prior weeks
    const priorBaseline = (activeWeek - 1) * SESSIONS_PER_WEEK_TARGET;
    const rawInWeek = Math.max(0, safeSessions.length - priorBaseline);
    const sessionsDone = Math.min(
      SESSIONS_PER_WEEK_TARGET,
      rawInWeek > 0 ? rawInWeek : safeSessions.length > 0 && activeWeek === 1 ? safeSessions.length : 0
    );
    const sessionPct = Math.min(
      100,
      Math.round((sessionsDone / SESSIONS_PER_WEEK_TARGET) * 100)
    );
    const recentSafe =
      sessions.length === 0 ||
      (!sessions[sessions.length - 1].redFlag && sessions[sessions.length - 1].painAfter <= 6);

    const combinedPct = Math.min(
      100,
      Math.round(sessionPct * 0.6 + (sessionsDone > 0 ? Math.max(romPct, 50) : 0) * 0.4)
    );

    const readyToAdvance =
      sessionsDone >= SESSIONS_PER_WEEK_TARGET &&
      recentSafe &&
      (romPct >= 70 || weekDynamicCount === 0);

    return {
      week: w.week,
      focus: w.focus,
      milestone: w.milestone,
      status: readyToAdvance ? "ready_to_advance" : "active",
      progressPct: readyToAdvance ? 100 : combinedPct,
      sessionsDone,
      sessionsTarget: SESSIONS_PER_WEEK_TARGET,
      romPct,
      bestPeakAngle,
      targetAngle: weekTargetAngle,
      painSafe: recentSafe,
      itemsCount: w.items.length,
    };
  });

  const active = weeks.find((w) => w.week === activeWeek) ?? weeks[0];
  const nextWeek: (1 | 2 | 3 | 4) | null =
    activeWeek < 4 ? ((activeWeek + 1) as 2 | 3 | 4) : null;
  const canAdvance = active.status === "ready_to_advance" && nextWeek !== null;

  const overallPct = Math.round(
    weeks.reduce((sum, w) => sum + w.progressPct, 0) / weeks.length
  );

  // Clinical recovery proofs (evidence of healing, not gimmicky badges)
  const painSteadyAchieved = sessions.some(
    (s) => !s.redFlag && s.painAfter <= s.painBefore && s.logs.some((l) => l.completedReps > 0)
  );
  const last7Days = sessions.filter((s) => s.startedAt >= Date.now() - 7 * 864e5 && !s.redFlag);
  const weekCleared = activeWeek > 1 || active.status === "ready_to_advance";

  const proofs: ClinicalProof[] = [
    {
      id: "first_safe",
      achieved: safeSessions.length >= 1,
      title: {
        ml: "ആദ്യ സുരക്ഷിത സെഷൻ",
        en: "First safe session",
      },
      detail: {
        ml: "വേദന പരിശോധിച്ച് ആദ്യ വ്യായാമം പൂർത്തിയാക്കി",
        en: "Completed a pain-checked rehab session",
      },
      metric: `${safeSessions.length}/1`,
    },
    {
      id: "pain_steady",
      achieved: painSteadyAchieved,
      title: {
        ml: "വേദന നിയന്ത്രിത ചലനം",
        en: "Pain-steady control",
      },
      detail: {
        ml: "വേദന കൂട്ടാതെ വ്യായാമം പൂർത്തിയാക്കി",
        en: "Finished reps without raising post-session pain",
      },
      metric: painSteadyAchieved ? "OK" : "--",
    },
    {
      id: "rom_gain",
      achieved: romGainDeg >= 5 || bestExcursionAll >= Math.max(15, active.targetAngle * 0.8),
      title: {
        ml: "ചലനപരിധി പുരോഗതി",
        en: "Range regained",
      },
      detail: {
        ml: "സന്ധിയുടെ ചലനകോൺ ലക്ഷ്യത്തിലേക്ക് അടുത്തു",
        en: "Measured joint motion progressed toward target",
      },
      metric:
        romGainDeg > 0
          ? `+${romGainDeg}°`
          : bestExcursionAll > 0
          ? `${bestExcursionAll}°`
          : "0°",
    },
    {
      id: "consistent_week",
      achieved: last7Days.length >= 3,
      title: {
        ml: "സ്ഥിരമായ പരിശീലനം",
        en: "Steady 7-day habit",
      },
      detail: {
        ml: "ഒരാഴ്ചയിൽ 3 സുരക്ഷിത സെഷനുകൾ",
        en: "3 safe sessions completed within 7 days",
      },
      metric: `${Math.min(3, last7Days.length)}/3`,
    },
    {
      id: "week_milestone",
      achieved: weekCleared,
      title: {
        ml: "ആഴ്ച ലക്ഷ്യം പൂർണം",
        en: "Weekly milestone cleared",
      },
      detail: {
        ml: "അടുത്ത ആഴ്ചയിലെ ഘട്ടത്തിലേക്ക് മുന്നേറാൻ തയ്യാർ",
        en: "Cleared prescribed weekly target safely",
      },
      metric: weekCleared ? `W${Math.min(4, activeWeek)}` : `W${activeWeek}`,
    },
  ];

  const unlockedProofCount = proofs.filter((p) => p.achieved).length;

  let healthierMessage: { ml: string; en: string };
  if (active.status === "ready_to_advance") {
    healthierMessage = nextWeek
      ? {
          ml: `ആഴ്ച ${activeWeek} ലക്ഷ്യം പൂർത്തിയായി! നിങ്ങൾ കൂടുതൽ ആരോഗ്യവാനായിരിക്കുന്നു. ഇപ്പോൾ ആഴ്ച ${nextWeek} ഘട്ടത്തിലേക്ക് മുന്നേറാം.`,
          en: `Week ${activeWeek} milestone complete! You are measurably stronger and ready to unlock Week ${nextWeek}.`,
        }
      : {
          ml: "അഭിനന്ദനങ്ങൾ! 4 ആഴ്ചത്തെ എല്ലാ ലക്ഷ്യങ്ങളും പൂർത്തിയായി. തുടർ പരിശോധനയ്ക്കായി PDF റിപ്പോർട്ട് ഫിസിയോതെറാപ്പിസ്റ്റിന് അയക്കാം.",
          en: "Congratulations! All 4 weekly milestones are complete. Share your clinical PDF report with your physiotherapist.",
        };
  } else if (romGainDeg >= 5) {
    healthierMessage = {
      ml: `നിങ്ങൾ കൂടുതൽ ആരോഗ്യവാനാകുന്നു. ചലനപരിധി +${romGainDeg}° മെച്ചപ്പെട്ടു. ആഴ്ച ${activeWeek} ലക്ഷ്യത്തിലേക്ക് ${active.progressPct}% പൂർത്തിയായി.`,
      en: `You're getting healthier: joint range improved by +${romGainDeg}°. Week ${activeWeek} milestone is ${active.progressPct}% complete.`,
    };
  } else if (safeSessions.length > 0) {
    const remaining = Math.max(0, active.sessionsTarget - active.sessionsDone);
    healthierMessage = {
      ml: `മികച്ച മുന്നേറ്റം! ആഴ്ച ${activeWeek} ലക്ഷ്യം പൂർത്തിയാക്കാൻ ${remaining} സുരക്ഷിത സെഷൻ കൂടി മതി.`,
      en: `Great steady progress! ${remaining} more safe session(s) to clear your Week ${activeWeek} milestone.`,
    };
  } else {
    healthierMessage = {
      ml: `ആഴ്ച ${activeWeek} ലക്ഷ്യം: ${active.milestone.ml}. ഇന്ന് ആദ്യ സുരക്ഷിത സെഷൻ തുടങ്ങാം.`,
      en: `Week ${activeWeek} goal: ${active.milestone.en}. Complete your first safe session today to start tracking.`,
    };
  }

  return {
    activeWeek,
    weeks,
    active,
    canAdvance,
    nextWeek,
    overallPct,
    totalSessions,
    totalReps,
    romGainDeg,
    painTrend,
    proofs,
    unlockedProofCount,
    healthierMessage,
  };
}

/**
 * Advances a patient's active recovery plan to the next weekly milestone
 * and persists the updated plan cleanly to IndexedDB (Dexie).
 */
export async function advancePlanToWeek(
  plan: Plan,
  targetWeek: 1 | 2 | 3 | 4,
  lang: Lang
): Promise<Plan> {
  const schedule =
    plan.weeklySchedule && plan.weeklySchedule.length === 4
      ? plan.weeklySchedule
      : buildFallbackSchedule(plan);
  const wk = schedule.find((w) => w.week === targetWeek) ?? schedule[0];

  const nextPlan: Plan = {
    ...plan,
    id: undefined,
    createdAt: Date.now(),
    activeWeek: targetWeek,
    weeklySchedule: schedule,
    items: wk.items,
    milestone: wk.milestone[lang],
    reviewAt: Date.now() + 7 * 864e5,
  };
  const id = await db.plans.add(nextPlan);
  return { ...nextPlan, id };
}
