import { useState } from "react";
import { BigButton, Card } from "./ui";
import { IconAward, IconCheck, IconLock, IconSpeaker, IconUnlock } from "./Icons";
import { evaluateMilestones, type MilestoneEvaluation } from "../lib/milestones";
import { speak } from "../lib/voice";
import type { Lang, Plan, Session } from "../types";

export function MilestoneJourney({
  plan,
  sessions,
  lang,
  compact = false,
  isImmobilized = false,
  onAdvanceWeek,
  onOpenFull,
}: {
  plan: Plan;
  sessions: Session[];
  lang: Lang;
  compact?: boolean;
  isImmobilized?: boolean;
  onAdvanceWeek?: (nextWeek: 1 | 2 | 3 | 4) => Promise<void> | void;
  onOpenFull?: () => void;
}) {
  const [advancing, setAdvancing] = useState(false);
  const evalData: MilestoneEvaluation = evaluateMilestones(plan, sessions);

  const handleAdvance = async () => {
    if (!evalData.nextWeek || !onAdvanceWeek) return;
    setAdvancing(true);
    try {
      await onAdvanceWeek(evalData.nextWeek);
      speak(
        lang === "ml"
          ? `അഭിനന്ദനങ്ങൾ! ആഴ്ച ${evalData.nextWeek} ഘട്ടം അൺലോക്ക് ചെയ്തു. നിങ്ങൾ കൂടുതൽ ആരോഗ്യവാനായിരിക്കുന്നു.`
          : `Congratulations! Week ${evalData.nextWeek} milestone is now unlocked. Your recovery is moving forward.`,
        lang
      );
    } finally {
      setAdvancing(false);
    }
  };

  if (compact) {
    return (
      <Card className="space-y-3.5 border-moss/20">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-moss">
              <IconAward size={15} />
              <span>
                {lang === "ml"
                  ? `വീണ്ടെടുക്കൽ ലക്ഷ്യങ്ങൾ · ആഴ്ച ${evalData.activeWeek}/4`
                  : `Recovery milestones · Week ${evalData.activeWeek} of 4`}
              </span>
            </div>
            <p className="mt-1 text-sm font-bold leading-snug text-ink">
              {evalData.active.milestone[lang]}
            </p>
          </div>
          <button
            type="button"
            onClick={() => speak(evalData.healthierMessage[lang], lang)}
            aria-label={lang === "ml" ? "ലക്ഷ്യം കേൾക്കുക" : "Hear milestone progress"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-moss hover:bg-mossSoft"
          >
            <IconSpeaker size={16} />
          </button>
        </div>

        {/* 4-Week Clinical Stepper */}
        <div className="grid grid-cols-4 gap-1.5" aria-label="4-week milestone progress">
          {evalData.weeks.map((w) => {
            const done = w.status === "completed" || w.status === "ready_to_advance";
            const active = w.status === "active";
            return (
              <div
                key={w.week}
                className={`rounded-xl border px-2 py-2 text-center ${
                  done
                    ? "border-moss/30 bg-mossSoft text-moss"
                    : active
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-paper text-slate"
                }`}
              >
                <div className="flex items-center justify-center gap-1 text-[11px] font-extrabold tabular-nums">
                  {done ? <IconCheck size={12} /> : w.status === "locked" ? <IconLock size={11} /> : null}
                  <span>{lang === "ml" ? `ആ${w.week}` : `W${w.week}`}</span>
                </div>
                <p
                  className={`mt-0.5 text-[10px] font-semibold tabular-nums ${
                    active ? "text-white/80" : ""
                  }`}
                >
                  {w.progressPct}%
                </p>
              </div>
            );
          })}
        </div>

        {/* Active Week Progress Bar */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-slate">
              {lang === "ml"
                ? `സുരക്ഷിത സെഷനുകൾ: ${evalData.active.sessionsDone}/${evalData.active.sessionsTarget}`
                : `Safe sessions: ${evalData.active.sessionsDone}/${evalData.active.sessionsTarget}`}
            </span>
            <span className="tabular-nums text-moss">{evalData.active.progressPct}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-paper">
            <div
              className="h-full rounded-full bg-moss transition-all duration-300"
              style={{ width: `${evalData.active.progressPct}%` }}
            />
          </div>
        </div>

        <p className="rounded-xl bg-paper px-3 py-2.5 text-xs font-medium leading-relaxed text-ink">
          {evalData.healthierMessage[lang]}
        </p>

        <div className="flex items-center justify-between gap-2">
          {evalData.canAdvance && !isImmobilized && onAdvanceWeek && evalData.nextWeek ? (
            <BigButton onClick={handleAdvance} disabled={advancing}>
              <IconUnlock size={16} />
              <span>
                {advancing
                  ? "..."
                  : lang === "ml"
                  ? `ആഴ്ച ${evalData.nextWeek} ലക്ഷ്യം അൺലോക്ക് ചെയ്യാം`
                  : `Unlock Week ${evalData.nextWeek} milestone`}
              </span>
            </BigButton>
          ) : (
            onOpenFull && (
              <button
                type="button"
                onClick={onOpenFull}
                className="text-xs font-bold text-moss underline underline-offset-2"
              >
                {lang === "ml"
                  ? `4 ആഴ്ച ലക്ഷ്യങ്ങളും ${evalData.unlockedProofCount}/5 നേട്ടങ്ങളും കാണുക`
                  : `View full 4-week roadmap & ${evalData.unlockedProofCount}/5 proofs`}
              </button>
            )
          )}
        </div>
      </Card>
    );
  }

  // Full 4-Week Roadmap + Clinical Recovery Proofs (Progress & Therapist views)
  return (
    <section className="space-y-4">
      <Card className="space-y-3.5 border-moss/25 bg-mossSoft/60">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-1.5 rounded-lg bg-white px-2.5 py-1 text-xs font-bold text-moss border border-moss/20">
              <IconAward size={14} />
              <span>
                {lang === "ml"
                  ? `ആകെ വീണ്ടെടുക്കൽ: ${evalData.overallPct}%`
                  : `4-week recovery roadmap · ${evalData.overallPct}%`}
              </span>
            </div>
            <h2 className="text-base font-extrabold text-ink">
              {lang === "ml"
                ? evalData.active.focus.ml
                : evalData.active.focus.en}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => speak(evalData.healthierMessage[lang], lang)}
            aria-label={lang === "ml" ? "പുരോഗതി കേൾക്കുക" : "Listen to milestone status"}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-moss/20 bg-white text-moss"
          >
            <IconSpeaker size={17} />
          </button>
        </div>

        <p className="rounded-xl border border-moss/15 bg-white p-3.5 text-sm font-medium leading-relaxed text-ink">
          {evalData.healthierMessage[lang]}
        </p>

        {evalData.canAdvance && !isImmobilized && onAdvanceWeek && evalData.nextWeek && (
          <BigButton onClick={handleAdvance} disabled={advancing}>
            <IconUnlock size={17} />
            <span>
              {advancing
                ? "..."
                : lang === "ml"
                ? `ആഴ്ച ${evalData.nextWeek} ഘട്ടത്തിലേക്ക് മുന്നേറാം`
                : `Advance to Week ${evalData.nextWeek} plan`}
            </span>
          </BigButton>
        )}
      </Card>

      {/* 4-Week Timeline Cards */}
      <div className="space-y-2.5">
        {evalData.weeks.map((w) => {
          const isCompleted = w.status === "completed";
          const isReady = w.status === "ready_to_advance";
          const isActive = w.status === "active";
          return (
            <div
              key={w.week}
              className={`rounded-2xl border p-4 shadow-card ${
                isCompleted || isReady
                  ? "border-moss/35 bg-white"
                  : isActive
                  ? "border-ink/40 bg-white"
                  : "border-line bg-paper/70 opacity-80"
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div
                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-xs font-extrabold ${
                      isCompleted || isReady
                        ? "bg-moss text-white"
                        : isActive
                        ? "bg-ink text-white"
                        : "border border-line bg-white text-slate"
                    }`}
                  >
                    {isCompleted || isReady ? <IconCheck size={15} /> : `W${w.week}`}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-moss">
                      {lang === "ml" ? `ആഴ്ച ${w.week}` : `Week ${w.week}`} ·{" "}
                      {isCompleted
                        ? lang === "ml"
                          ? "പൂർത്തിയായി"
                          : "Completed"
                        : isReady
                        ? lang === "ml"
                          ? "ലക്ഷ്യം നേടി!"
                          : "Milestone achieved!"
                        : isActive
                        ? lang === "ml"
                          ? "ഇപ്പോഴത്തെ ഘട്ടം"
                          : "In progress"
                        : lang === "ml"
                        ? "അടുത്ത ഘട്ടം"
                        : "Upcoming"}
                    </p>
                    <p className="mt-0.5 text-sm font-bold text-ink">{w.focus[lang]}</p>
                    <p className="mt-1 text-xs leading-relaxed text-slate">{w.milestone[lang]}</p>
                  </div>
                </div>
                <span className="shrink-0 font-mono text-xs font-bold tabular-nums text-ink">
                  {w.progressPct}%
                </span>
              </div>

              {(isActive || isReady || isCompleted) && (
                <div className="mt-3 space-y-2 border-t border-line pt-2.5">
                  <div className="h-1.5 overflow-hidden rounded-full bg-paper">
                    <div
                      className="h-full rounded-full bg-moss transition-all duration-300"
                      style={{ width: `${w.progressPct}%` }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] font-semibold text-slate tabular-nums">
                    <span>
                      {lang === "ml" ? "സെഷനുകൾ" : "Sessions"}: {w.sessionsDone}/{w.sessionsTarget}
                    </span>
                    {w.targetAngle > 0 && (
                      <span>
                        {lang === "ml" ? "ചലനകോൺ" : "ROM"}: {w.bestPeakAngle}°/{w.targetAngle}° ({w.romPct}%)
                      </span>
                    )}
                    <span className={w.painSafe ? "text-moss" : "text-crimson"}>
                      {w.painSafe
                        ? lang === "ml"
                          ? "വേദന സുരക്ഷിതം"
                          : "Pain controlled"
                        : lang === "ml"
                        ? "വേദന ശ്രദ്ധിക്കുക"
                        : "Review pain"}
                    </span>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Clinical Recovery Proofs */}
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-ink">
            {lang === "ml" ? "വീണ്ടെടുക്കൽ തെളിവുകൾ" : "Clinical recovery proofs"}
          </h3>
          <span className="rounded-lg bg-mossSoft px-2.5 py-0.5 text-xs font-bold text-moss tabular-nums">
            {evalData.unlockedProofCount}/{evalData.proofs.length}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-2">
          {evalData.proofs.map((p) => (
            <div
              key={p.id}
              className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                p.achieved
                  ? "border-moss/30 bg-mossSoft/50"
                  : "border-line bg-paper/60 opacity-70"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${
                    p.achieved ? "bg-moss text-white" : "border border-line bg-white text-slate"
                  }`}
                >
                  {p.achieved ? <IconCheck size={13} /> : <IconLock size={11} />}
                </span>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-ink">{p.title[lang]}</p>
                  <p className="truncate text-[11px] text-slate">{p.detail[lang]}</p>
                </div>
              </div>
              <span
                className={`shrink-0 rounded-md px-2 py-0.5 font-mono text-[11px] font-bold tabular-nums ${
                  p.achieved ? "bg-white text-moss" : "bg-white text-slate"
                }`}
              >
                {p.metric}
              </span>
            </div>
          ))}
        </div>
      </Card>
    </section>
  );
}
