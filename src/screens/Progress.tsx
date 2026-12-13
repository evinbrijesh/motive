import { useEffect, useMemo, useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BigButton, Card, LangToggle, t } from "../components/ui";
import { MilestoneJourney } from "../components/MilestoneJourney";
import { IconShare } from "../components/Icons";
import { EXERCISES } from "../data/exercises";
import { sessionsFor } from "../lib/db";
import {
  displayExerciseAngle,
  displayTargetAngle,
  evaluateMilestones,
  isExtensionExercise,
} from "../lib/milestones";
import { shareFamilyUpdate } from "../lib/motivation";
import { shareReport } from "../lib/report";
import { useApp } from "../store";
import type { ExerciseId, Session } from "../types";

export function Progress() {
  const { patient, plan, lang, setLang, setScreen, advanceMilestoneWeek } = useApp();
  const [sessions, setSessions] = useState<Session[]>([]);
  const [loading, setLoading] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [familyMsg, setFamilyMsg] = useState("");

  const available = useMemo(
    () =>
      plan
        ? plan.items.map((i) => i.exerciseId)
        : (Object.keys(EXERCISES) as ExerciseId[]),
    [plan]
  );

  const [pick, setPick] = useState<ExerciseId>(available[0] ?? "heel_slide");

  useEffect(() => {
    if (!available.includes(pick) && available[0]) {
      setPick(available[0]);
    }
  }, [available, pick]);

  useEffect(() => {
    if (!patient?.id) {
      setLoading(false);
      return;
    }
    let alive = true;
    setLoading(true);
    void sessionsFor(patient.id, 365)
      .then((rows) => {
        if (alive) setSessions(rows);
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [patient?.id]);

  const isExt = isExtensionExercise(pick);
  const data = useMemo(
    () =>
      sessions.map((s) => {
        const log = s.logs.find((l) => l.exerciseId === pick);
        return {
          day: new Date(s.startedAt).toLocaleDateString(undefined, {
            day: "numeric",
            month: "short",
          }),
          peak:
            log != null ? displayExerciseAngle(pick, log.peakAngle) : null,
          pain: s.painAfter,
        };
      }),
    [sessions, pick]
  );

  const first = data.find((d) => d.peak != null)?.peak ?? 0;
  const last = [...data].reverse().find((d) => d.peak != null)?.peak ?? 0;
  const gain = last - first;
  const latestPain = sessions[sessions.length - 1]?.painAfter ?? 0;
  const rawTargetAngle =
    plan?.items.find((i) => i.exerciseId === pick)?.targetAngle ??
    EXERCISES[pick].angle.targetAngle;
  const targetAngle = displayTargetAngle(pick, rawTargetAngle);

  const handleShare = async () => {
    if (!patient || !plan) return;
    setSharing(true);
    await shareReport(patient, plan, sessions);
    setSharing(false);
  };

  const handleFamilyShare = async () => {
    if (!patient || !plan) return;
    const evalData = evaluateMilestones(plan, sessions);
    const res = await shareFamilyUpdate(patient, plan, sessions, evalData, lang);
    setFamilyMsg(
      res === "shared"
        ? lang === "ml"
          ? "കുടുംബത്തിന് പുരോഗതി അയച്ചു."
          : "Progress update sent to family."
        : res === "whatsapp"
        ? lang === "ml"
          ? "WhatsApp-ൽ കുടുംബ അപ്ഡേറ്റ് തുറന്നു."
          : "Opened WhatsApp family update."
        : lang === "ml"
        ? "സന്ദേശം കോപ്പി ചെയ്തു."
        : "Family message copied."
    );
  };

  return (
    <main className="mx-auto max-w-[440px] space-y-4 px-4 pb-28 pt-5">
      <header className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            {t("progress", lang)}
          </h1>
          <p className="mt-0.5 text-xs text-slate">
            {patient ? patient.name : lang === "ml" ? "ചലന പുരോഗതി" : "Recovery log"}
          </p>
        </div>
        <LangToggle lang={lang} onChange={setLang} />
      </header>

      {loading ? (
        <Card className="py-10 text-center text-sm text-slate">
          {lang === "ml" ? "വിവരങ്ങൾ ലോഡ് ചെയ്യുന്നു..." : "Loading recovery history..."}
        </Card>
      ) : (
        <>
          {plan && (
            <MilestoneJourney
              plan={plan}
              sessions={sessions}
              lang={lang}
              isImmobilized={patient?.phase === "immobilization"}
              onAdvanceWeek={advanceMilestoneWeek}
            />
          )}

          {sessions.length === 0 ? (
        <Card className="space-y-3 py-8 text-center">
          <h2 className="text-base font-bold text-ink">
            {lang === "ml" ? "ഇതുവരെ സെഷനുകൾ ഒന്നുമില്ല" : "No sessions recorded yet"}
          </h2>
          <p className="text-sm text-slate">
            {lang === "ml"
              ? "നിങ്ങളുടെ ആദ്യ വ്യായാമ സെഷൻ പൂർത്തിയാക്കുമ്പോൾ ഇവിടെ ചലന കോണും വേദനയും കാണാം."
              : "Complete your first guided session to track peak joint angles and pain scores."}
          </p>
          {patient?.phase === "mobilization" && (
            <BigButton onClick={() => setScreen("session")}>
              {t("startSession", lang)}
            </BigButton>
          )}
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-3 gap-2.5">
            <Card className="!p-3.5 text-center">
              <p className="text-2xl font-extrabold text-moss tabular-nums">
                {gain >= 0 ? "+" : ""}
                {Math.round(gain)}°
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate">
                {lang === "ml" ? "കോൺ വളർച്ച" : "ROM change"}
              </p>
            </Card>
            <Card className="!p-3.5 text-center">
              <p className="text-2xl font-extrabold text-ink tabular-nums">
                {sessions.length}
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate">
                {lang === "ml" ? "സെഷനുകൾ" : "Sessions"}
              </p>
            </Card>
            <Card className="!p-3.5 text-center">
              <p
                className={`text-2xl font-extrabold tabular-nums ${
                  latestPain <= 3
                    ? "text-moss"
                    : latestPain <= 6
                    ? "text-amber"
                    : "text-crimson"
                }`}
              >
                {latestPain}
                <span className="text-sm font-semibold text-slate">/10</span>
              </p>
              <p className="mt-0.5 text-xs font-semibold text-slate">
                {lang === "ml" ? "അവസാന വേദന" : "Latest pain"}
              </p>
            </Card>
          </div>

          <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
            {available.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setPick(id)}
                className={`shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                  pick === id
                    ? "border-ink bg-ink text-white"
                    : "border-line bg-white text-slate hover:text-ink"
                }`}
              >
                {EXERCISES[id].name[lang]}
              </button>
            ))}
          </div>

          <Card>
            <div className="mb-2 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-ink">
                  {lang === "ml"
                    ? `${EXERCISES[pick].name.ml}: ${isExt ? "നിവർത്തൽ വളർച്ച" : "ചലന കോൺ"}`
                    : `${EXERCISES[pick].name.en}: ${isExt ? "extension achieved" : "peak angle per session"}`}
                </h2>
                <p className="text-xs text-slate">
                  {lang === "ml"
                    ? `ലക്ഷ്യം: ${targetAngle}°${isExt ? ` (നിവർത്തൽ പരിധി ${rawTargetAngle}°)` : ""}`
                    : `Therapist target: ${targetAngle}°${isExt ? ` (${rawTargetAngle}° lag goal)` : ""}`}
                </p>
              </div>
              <span className="rounded-lg bg-mossSoft px-2.5 py-1 text-xs font-bold text-moss tabular-nums">
                {last}°
              </span>
            </div>

            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 12, right: 8, bottom: 0, left: -24 }}>
                  <defs>
                    <linearGradient id="romFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0F4C3A" stopOpacity={0.25} />
                      <stop offset="95%" stopColor="#0F4C3A" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: "#4F5B66" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, Math.max(100, targetAngle + 15)]}
                    tick={{ fontSize: 11, fill: "#4F5B66" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #DCE1DD",
                      fontSize: 12,
                    }}
                  />
                  <ReferenceLine
                    y={targetAngle}
                    stroke="#0F4C3A"
                    strokeDasharray="4 4"
                    strokeOpacity={0.6}
                  />
                  <Area
                    type="monotone"
                    dataKey="peak"
                    stroke="#0F4C3A"
                    strokeWidth={2.5}
                    fill="url(#romFill)"
                    dot={{ r: 3.5, fill: "#0F4C3A", strokeWidth: 0 }}
                    connectNulls
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <Card>
            <div className="mb-2 flex items-center justify-between">
              <h2 className="text-sm font-bold text-ink">
                {lang === "ml"
                  ? "വ്യായാമത്തിന് ശേഷമുള്ള വേദന"
                  : "Post-exercise pain per session (0 to 10)"}
              </h2>
              <span className="text-xs font-semibold text-slate">0 to 10</span>
            </div>
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: -24 }}>
                  <defs>
                    <linearGradient id="painFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#C81E1E" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="#C81E1E" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" vertical={false} />
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: "#4F5B66" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 10]}
                    tick={{ fontSize: 11, fill: "#4F5B66" }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 12,
                      border: "1px solid #DCE1DD",
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="pain"
                    stroke="#C81E1E"
                    strokeWidth={2.5}
                    fill="url(#painFill)"
                    dot={{ r: 3.5, fill: "#C81E1E", strokeWidth: 0 }}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </Card>

          <BigButton variant="dark" onClick={handleShare} disabled={sharing}>
            <IconShare size={17} />
            <span>
              {sharing
                ? "..."
                : lang === "ml"
                ? "ഫിസിയോതെറാപ്പിസ്റ്റിന് PDF അയക്കുക"
                : "Share clinical PDF report"}
            </span>
          </BigButton>

          <BigButton variant="ghost" onClick={() => void handleFamilyShare()}>
            <IconShare size={16} />
            <span>
              {lang === "ml"
                ? "കുടുംബത്തിന് WhatsApp അപ്ഡേറ്റ് അയക്കുക"
                : "Send family update (WhatsApp)"}
            </span>
          </BigButton>
          {familyMsg && (
            <p className="text-center text-xs font-semibold text-moss">{familyMsg}</p>
          )}
            </>
          )}
        </>
      )}
    </main>
  );
}
