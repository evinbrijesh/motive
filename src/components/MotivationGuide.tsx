import { useState } from "react";
import { Card } from "./ui";
import { FamilyVoiceCard } from "./FamilyVoiceCard";
import {
  IconCheck,
  IconShare,
  IconShield,
  IconSpeaker,
} from "./Icons";
import {
  buildMotivationGuide,
  shareFamilyUpdate,
} from "../lib/motivation";
import type { MilestoneEvaluation } from "../lib/milestones";
import { speakSarvam } from "../lib/voice";
import type { Lang, Patient, Plan, Session } from "../types";

export function MotivationGuide({
  patient,
  plan,
  lastSession,
  allSessions,
  milestoneEval,
  lang,
}: {
  patient: Patient;
  plan: Plan;
  lastSession: Session;
  allSessions: Session[];
  milestoneEval: MilestoneEvaluation;
  lang: Lang;
}) {
  const [familyShared, setFamilyShared] = useState("");
  const guide = buildMotivationGuide(
    patient,
    plan,
    lastSession,
    allSessions,
    milestoneEval
  );

  const handleFamilyShare = async () => {
    const res = await shareFamilyUpdate(
      patient,
      plan,
      allSessions,
      milestoneEval,
      lang
    );
    setFamilyShared(
      res === "shared"
        ? lang === "ml"
          ? "കുടുംബത്തിന് അപ്ഡേറ്റ് അയച്ചു."
          : "Recovery update shared with family."
        : res === "whatsapp"
        ? lang === "ml"
          ? "WhatsApp-ൽ കുടുംബ അപ്ഡേറ്റ് തുറന്നു."
          : "Opened WhatsApp family update."
        : lang === "ml"
        ? "കുടുംബ സന്ദേശം കോപ്പി ചെയ്തു."
        : "Family message copied."
    );
  };

  return (
    <section className="space-y-4">
      {/* 1. Post-Session Motivation Guide Header */}
      <Card
        className={`space-y-3.5 ${
          guide.safetyProtected
            ? "border-amber/30 bg-amberSoft/50"
            : "border-moss/25 bg-white"
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="space-y-1">
            <span
              className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold ${
                guide.safetyProtected
                  ? "bg-white text-amber border border-amber/30"
                  : "bg-mossSoft text-moss"
              }`}
            >
              <IconShield size={13} />
              <span>
                {guide.safetyProtected
                  ? lang === "ml"
                    ? "സുരക്ഷിത വിശ്രമ മാർഗ്ഗനിർദ്ദേശം"
                    : "Smart Safety Stop"
                  : lang === "ml"
                  ? "സെഷന് ശേഷമുള്ള പ്രോത്സാഹന ഗൈഡ്"
                  : "Post-session motivation guide"}
              </span>
            </span>
            <h2 className="text-base font-extrabold leading-snug text-ink">
              {guide.headline[lang]}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => void speakSarvam(guide.spokenScript[lang], lang)}
            aria-label={lang === "ml" ? "പ്രോത്സാഹനം കേൾക്കുക" : "Hear motivation guide"}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-line bg-paper text-moss"
          >
            <IconSpeaker size={16} />
          </button>
        </div>

        <p className="rounded-xl bg-paper p-3.5 text-sm leading-relaxed text-ink">
          {guide.whyTodayMattered[lang]}
        </p>

        {/* Family Voice Encouragement Player */}
        {patient.id && (
          <FamilyVoiceCard
            patientId={patient.id}
            lang={lang}
            mode="celebrate"
          />
        )}

        {/* Safe Weekly Rhythm (Rest days honored, zero streak guilt) */}
        <div className="rounded-xl border border-line bg-paper px-3.5 py-3">
          <div className="flex items-center justify-between text-xs font-bold text-ink">
            <span>
              {lang === "ml"
                ? "ആഴ്ചയിലെ സുരക്ഷിത താളം (വിശ്രമ ദിവസങ്ങൾ ഉൾപ്പെടെ)"
                : "Safe weekly rhythm (rest days honored)"}
            </span>
            <span className="tabular-nums text-moss">
              {guide.weeklyRhythm.safeThisWeek}/{guide.weeklyRhythm.weeklyGoal}
            </span>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-slate">
            {guide.weeklyRhythm.line[lang]}
          </p>
        </div>

        {/* 1-Tap Family / WhatsApp Update */}
        <button
          type="button"
          onClick={() => void handleFamilyShare()}
          className="flex w-full items-center justify-center gap-2 rounded-xl border border-moss/30 bg-mossSoft py-3 text-xs font-bold text-moss transition hover:bg-moss hover:text-white active:scale-[0.99]"
        >
          <IconShare size={15} />
          <span>
            {lang === "ml"
              ? "കുടുംബത്തിന് WhatsApp അപ്ഡേറ്റ് അയക്കാം"
              : "Send family pride update (WhatsApp)"}
          </span>
        </button>
        {familyShared && (
          <p className="text-center text-xs font-semibold text-moss">
            {familyShared}
          </p>
        )}
      </Card>

      {/* 2. "Life Back" Daily-Life Freedom Ladder */}
      <Card className="space-y-3">
        <div>
          <h3 className="text-sm font-extrabold text-ink">
            {lang === "ml"
              ? "തിരികെ ലഭിക്കുന്ന ദൈനംദിന സ്വാതന്ത്ര്യം"
              : "Real-life freedoms you are regaining"}
          </h3>
          <p className="mt-0.5 text-xs text-slate">
            {lang === "ml"
              ? "ഓരോ ആഴ്ചയിലെയും ചെറിയ ചലന വളർച്ച യഥാർത്ഥ ജീവിതത്തിലേക്ക് നയിക്കുന്നു."
              : "How your joint range and steady sessions translate into everyday independence."}
          </p>
        </div>

        <div className="space-y-2">
          {guide.freedoms.map((f) => (
            <div
              key={f.week}
              className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 ${
                f.isCurrentFocus
                  ? "border-moss/35 bg-mossSoft/60"
                  : f.unlocked
                  ? "border-moss/20 bg-white"
                  : "border-line bg-paper"
              }`}
            >
              <div
                className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-xs font-extrabold ${
                  f.unlocked
                    ? "bg-moss text-white"
                    : f.isCurrentFocus
                    ? "bg-ink text-white"
                    : "bg-white text-slate border border-line"
                }`}
              >
                {f.unlocked ? <IconCheck size={14} /> : `W${f.week}`}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-bold text-ink">{f.title[lang]}</p>
                  {f.isCurrentFocus && (
                    <span className="shrink-0 rounded-md bg-white px-2 py-0.5 text-[10px] font-bold text-moss border border-moss/20">
                      {lang === "ml" ? "ഇപ്പോഴത്തെ ലക്ഷ്യം" : "Now"}
                    </span>
                  )}
                </div>
                <p className="mt-0.5 text-[11px] leading-relaxed text-slate">
                  {f.detail[lang]}
                </p>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* 3. Post-Session Care & Gentle Next-Step Guide */}
      <Card className="space-y-3">
        <h3 className="text-sm font-extrabold text-ink">
          {lang === "ml"
            ? "ഇനി ശ്രദ്ധിക്കേണ്ട 3 കാര്യങ്ങൾ"
            : "Your 3-step recovery guide after today"}
        </h3>
        <ol className="space-y-2.5">
          {guide.postSessionTips.map((tip, idx) => (
            <li
              key={idx}
              className="flex items-start gap-3 rounded-xl border border-line bg-paper px-3.5 py-3"
            >
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-ink text-[11px] font-extrabold text-white">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-ink">{tip.title[lang]}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-slate">
                  {tip.body[lang]}
                </p>
              </div>
            </li>
          ))}
        </ol>
      </Card>
    </section>
  );
}
