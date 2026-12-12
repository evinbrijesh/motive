import { useEffect, useState } from "react";
import { BigButton, Card, RecoveryRing, t } from "../components/ui";
import { IconAward, IconCheck, IconShare, IconShield, IconSpeaker } from "../components/Icons";
import { EXERCISES } from "../data/exercises";
import { sessionsFor } from "../lib/db";
import { shareReport } from "../lib/report";
import { speak } from "../lib/voice";
import { useApp } from "../store";
import type { Session } from "../types";

export function Summary() {
  const { patient, plan, lang, lastSession, setScreen } = useApp();
  const [history, setHistory] = useState<Session[]>([]);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");

  useEffect(() => {
    if (!patient?.id) return;
    void sessionsFor(patient.id, 30).then(setHistory);
  }, [patient?.id]);

  if (!patient || !plan || !lastSession) {
    return (
      <main className="mx-auto max-w-[440px] p-6">
        <BigButton onClick={() => setScreen("home")}>{t("backHome", lang)}</BigButton>
      </main>
    );
  }

  const done = lastSession.logs.reduce((n, l) => n + l.completedReps, 0);
  const planned = lastSession.logs.reduce((n, l) => n + l.plannedReps, 0);
  const pct = planned ? Math.min(100, Math.round((done / planned) * 100)) : 0;

  // Compute real evidence-based milestone & motivational insights from recorded sessions
  const allSessions = history.some((s) => s.id === lastSession.id)
    ? history
    : [...history, lastSession];
  const sessionCount = allSessions.length;
  const activeWeek = plan.activeWeek ?? 1;

  const firstPeak =
    allSessions[0]?.logs.reduce((m, l) => Math.max(m, l.peakAngle), 0) ?? 0;
  const todayPeak = lastSession.logs.reduce((m, l) => Math.max(m, l.peakAngle), 0);
  const romDelta = todayPeak - firstPeak;

  const painDelta = lastSession.painAfter - lastSession.painBefore;
  const milestoneQuote = lastSession.redFlag
    ? {
        ml: "ഇന്ന് സുരക്ഷയ്ക്കായി നിർത്തിയത് ശരിയായ തീരുമാനമാണ്. വിശ്രമിച്ച ശേഷം ഫിസിയോതെറാപ്പിസ്റ്റിനോട് സംസാരിക്കുക.",
        en: "Stopping safely today protects your recovery. Rest well and contact your physiotherapist before resuming.",
      }
    : pct >= 80 && romDelta > 0
    ? {
        ml: `നിങ്ങളുടെ ചലനപരിധി ആദ്യ സെഷനേക്കാൾ ${romDelta}° മെച്ചപ്പെട്ടു. പതുക്കെയുള്ള ഓരോ തവണയും സന്ധിക്ക് ബലം നൽകുന്നു.`,
        en: `Your peak joint range improved by ${romDelta}° compared to your first recorded session. Consistent slow reps rebuild strength steadily.`,
      }
    : painDelta <= 0
    ? {
        ml: `ഇന്ന് ${done} തവണ പൂർത്തിയാക്കിയ ശേഷവും വേദന വർദ്ധിച്ചിട്ടില്ല. ആഴ്ച ${activeWeek} ലക്ഷ്യത്തിലേക്ക് നിങ്ങൾ നന്നായി മുന്നേറുന്നു.`,
        en: `You completed ${done} reps today without raising pain. You are building safe momentum toward your Week ${activeWeek} milestone.`,
      }
    : {
        ml: `ഇതുവരെ ${sessionCount} സെഷനുകൾ പൂർത്തിയാക്കി. സ്ഥിരമായ ചെറിയ ചലനങ്ങളാണ് വീണ്ടെടുപ്പിന്റെ അടിസ്ഥാനം.`,
        en: `You have logged ${sessionCount} session(s) so far. Small, consistent daily movements make recovery durable.`,
      };

  const send = async () => {
    setBusy(true);
    const res = await shareReport(patient, plan, allSessions);
    setBusy(false);
    setMsg(
      res === "shared"
        ? lang === "ml"
          ? "റിപ്പോർട്ട് ഫിസിയോതെറാപ്പിസ്റ്റിന് അയച്ചു."
          : "Report sent to physiotherapist."
        : lang === "ml"
        ? "PDF റിപ്പോർട്ട് ഫോണിൽ സേവ് ചെയ്തു."
        : "PDF report saved to device."
    );
  };

  return (
    <main className="mx-auto max-w-[440px] space-y-5 px-4 pb-12 pt-6">
      <header className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-mossSoft text-moss">
          <IconCheck size={24} />
        </div>
        <h1 className="mt-3 text-2xl font-extrabold tracking-tight text-ink">
          {t("summaryTitle", lang)}
        </h1>
        <p className="mt-1 text-xs font-medium text-slate">
          {new Date(lastSession.startedAt).toLocaleString()}
        </p>
      </header>

      {lastSession.redFlag && (
        <div className="flex items-start gap-3 rounded-2xl border border-crimson/25 bg-crimsonSoft p-4 text-crimson">
          <IconShield size={20} className="mt-0.5 shrink-0" />
          <div>
            <p className="text-sm font-bold">{t("redFlagTitle", lang)}</p>
            <p className="mt-0.5 text-xs leading-relaxed text-ink">
              {t("redFlagBody", lang)}
            </p>
          </div>
        </div>
      )}

      {/* Day Summary KPI Card */}
      <Card className="flex items-center justify-between gap-4">
        <div className="space-y-2">
          <div>
            <p className="text-xs font-semibold text-slate">{t("rep", lang)}</p>
            <p className="text-3xl font-extrabold tabular-nums text-ink">
              {done}
              <span className="text-lg font-semibold text-slate">/{planned}</span>
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-line bg-paper px-3 py-1 text-xs font-bold text-ink">
            <span>{lang === "ml" ? "വേദന" : "Pain"}:</span>
            <span className="tabular-nums">
              {lastSession.painBefore} → {lastSession.painAfter}
            </span>
          </div>
        </div>
        <RecoveryRing
          percent={pct}
          size={88}
          stroke={7}
          label={lang === "ml" ? "പൂർണം" : "done"}
        />
      </Card>

      {/* Milestone Check & Motivation Card */}
      <Card className="space-y-3 border-moss/25 bg-mossSoft">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-moss">
            <IconAward size={18} />
            <h2 className="text-sm font-extrabold">
              {lang === "ml"
                ? `ആഴ്ച ${activeWeek} ലക്ഷ്യ പരിശോധന`
                : `Week ${activeWeek} milestone check`}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => speak(milestoneQuote[lang], lang)}
            aria-label={lang === "ml" ? "കേൾക്കുക" : "Read encouragement aloud"}
            className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-moss border border-moss/20"
          >
            <IconSpeaker size={15} />
          </button>
        </div>

        <p className="text-xs font-semibold text-ink">{plan.milestone}</p>

        <blockquote className="rounded-xl border border-moss/15 bg-white p-3.5 text-sm leading-relaxed text-ink">
          "{milestoneQuote[lang]}"
        </blockquote>

        <div className="flex flex-wrap gap-3 text-xs font-semibold text-moss">
          <span>
            {lang === "ml"
              ? `ആകെ സെഷനുകൾ: ${sessionCount}`
              : `Total sessions: ${sessionCount}`}
          </span>
          {todayPeak > 0 && (
            <span>
              {lang === "ml"
                ? `ഇന്നത്തെ ഉയർന്ന കോൺ: ${todayPeak}°`
                : `Today's peak angle: ${todayPeak}°`}
            </span>
          )}
        </div>
      </Card>

      {/* Per-Exercise Breakdown */}
      <section className="space-y-2">
        <h2 className="text-sm font-bold text-ink">
          {lang === "ml" ? "വ്യായാമ വിവരങ്ങൾ" : "Exercise breakdown"}
        </h2>
        {lastSession.logs.map((l, i) => {
          const ex = EXERCISES[l.exerciseId];
          return (
            <div
              key={i}
              className="flex items-center justify-between rounded-2xl border border-line bg-white px-4 py-3.5 shadow-card"
            >
              <div className="min-w-0 pr-2">
                <p className="truncate text-sm font-bold text-ink">{ex.name[lang]}</p>
                <p className="mt-0.5 text-xs text-slate tabular-nums">
                  {l.completedReps}/{l.plannedReps} {t("rep", lang)} · {l.peakAngle}°
                  {l.skipped ? (lang === "ml" ? " · ഒഴിവാക്കി" : " · skipped") : ""}
                </p>
              </div>
              <span
                className={`shrink-0 rounded-lg px-2.5 py-1 text-xs font-bold tabular-nums ${
                  l.quality >= 0.8
                    ? "bg-mossSoft text-moss"
                    : l.quality >= 0.5
                    ? "bg-amberSoft text-amber"
                    : "bg-paper text-slate"
                }`}
              >
                {Math.round(l.quality * 100)}%
              </span>
            </div>
          );
        })}
      </section>

      <div className="space-y-2.5 pt-2">
        <BigButton onClick={send} disabled={busy}>
          <IconShare size={17} />
          <span>{busy ? "..." : t("shareWithTherapist", lang)}</span>
        </BigButton>
        {msg && <p className="text-center text-xs font-semibold text-moss">{msg}</p>}
        <BigButton variant="ghost" onClick={() => setScreen("home")}>
          {t("backHome", lang)}
        </BigButton>
      </div>
    </main>
  );
}
