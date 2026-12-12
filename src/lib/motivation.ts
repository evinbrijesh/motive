import type {
  InjuryCategory,
  Lang,
  Patient,
  Plan,
  Session,
} from "../types";
import type { MilestoneEvaluation } from "./milestones";

export interface LifeBackFreedom {
  week: 1 | 2 | 3 | 4;
  title: { ml: string; en: string };
  detail: { ml: string; en: string };
  unlocked: boolean;
  isCurrentFocus: boolean;
}

export interface RecoveryCareTip {
  title: { ml: string; en: string };
  body: { ml: string; en: string };
}

export interface MotivationGuideData {
  safetyProtected: boolean;
  headline: { ml: string; en: string };
  whyTodayMattered: { ml: string; en: string };
  weeklyRhythm: {
    safeThisWeek: number;
    weeklyGoal: number;
    restDaysHonored: number;
    line: { ml: string; en: string };
  };
  freedoms: LifeBackFreedom[];
  activeFreedom: LifeBackFreedom;
  nextFreedom: LifeBackFreedom | null;
  postSessionTips: RecoveryCareTip[];
  spokenScript: { ml: string; en: string };
}

const LOWER_LIMB_FREEDOMS: Array<{
  week: 1 | 2 | 3 | 4;
  title: { ml: string; en: string };
  detail: { ml: string; en: string };
}> = [
  {
    week: 1,
    title: {
      ml: "കിടക്കയിൽ സുരക്ഷിത ചലനവും വീക്കം കുറയലും",
      en: "Comfortable bed movement & swelling control",
    },
    detail: {
      ml: "കാലിലെ രക്തയോട്ടം മെച്ചപ്പെടുകയും തുടപേശികൾ വീണ്ടും സജീവമാകുകയും ചെയ്യുന്നു.",
      en: "Steady blood flow, calmer swelling, and thigh muscles waking back up safely.",
    },
  },
  {
    week: 2,
    title: {
      ml: "കട്ടിലിന്റെ വക്കിൽ സുഖമായി ഇരിക്കാം",
      en: "Sitting comfortably on the edge of the bed",
    },
    detail: {
      ml: "കാൽമുട്ട് വളയ്ക്കാൻ എളുപ്പമാകുന്നതിനാൽ ഇരിക്കാനും വസ്ത്രം മാറാനും കുറച്ച് സഹായം മതി.",
      en: "Easier knee bend makes sitting up, getting dressed, and resting feet down much easier.",
    },
  },
  {
    week: 3,
    title: {
      ml: "കസേരയിൽ നിന്ന് ഉറപ്പോടെ എഴുന്നേൽക്കാം",
      en: "Standing from a dining chair & walking indoors",
    },
    detail: {
      ml: "ഇടുപ്പിന്റെയും തുടയുടെയും ബലം വർദ്ധിക്കുന്നതിനാൽ മുറിക്കുള്ളിൽ ആത്മവിശ്വാസത്തോടെ നീങ്ങാം.",
      en: "Stronger hip and knee control for standing up steadily and walking across the room.",
    },
  },
  {
    week: 4,
    title: {
      ml: "വരാന്തയിലേക്ക് നടക്കാനും ചെറിയ പടി കയറാനും",
      en: "Stepping out to the verandah & daily independence",
    },
    detail: {
      ml: "സ്വന്തമായി ദൈനംദിന കാര്യങ്ങൾ ചെയ്യാനും വീടിന് പുറത്തേക്ക് നടക്കാനും തയ്യാറാകുന്നു.",
      en: "Confident everyday balance for stepping outside, family time, and low steps.",
    },
  },
];

const ANKLE_FREEDOMS: Array<{
  week: 1 | 2 | 3 | 4;
  title: { ml: string; en: string };
  detail: { ml: string; en: string };
}> = [
  {
    week: 1,
    title: {
      ml: "കണങ്കാലിലെ വീക്കം കുറയ്ക്കലും മൃദു ചലനവും",
      en: "Calmer ankle swelling & gentle mobility",
    },
    detail: {
      ml: "കാൽവിരലുകളും കണങ്കാലും അയവുള്ളതാകുകയും ഭാരം കുറഞ്ഞ അനുഭവം ലഭിക്കുകയും ചെയ്യുന്നു.",
      en: "Gentle pumping clears stiffness and restores circulation after cast removal.",
    },
  },
  {
    week: 2,
    title: {
      ml: "കാൽ തറയിൽ സുഖമായി വയ്ക്കാം",
      en: "Placing your foot flat comfortably",
    },
    detail: {
      ml: "ഇരിക്കുമ്പോൾ കാൽ നിലത്ത് ഉറപ്പിച്ചു വയ്ക്കാനും ചെരിപ്പ് ഇടാനും എളുപ്പമാകുന്നു.",
      en: "Easier ankle bend for resting your foot flat and wearing footwear comfortably.",
    },
  },
  {
    week: 3,
    title: {
      ml: "പിന്തുണയോടെ ഉറച്ചു നിൽക്കാം",
      en: "Steady supported standing & weight transfer",
    },
    detail: {
      ml: "കണങ്കാൽ പേശികൾ ബലപ്പെടുന്നതിനാൽ നിൽക്കുമ്പോഴുള്ള വിറയൽ കുറയുന്നു.",
      en: "Stronger calf and ankle support for steadier standing without wobble.",
    },
  },
  {
    week: 4,
    title: {
      ml: "സ്വാഭാവിക നടത്തത്തിലേക്ക് മടങ്ങാം",
      en: "Smooth everyday walking & uneven ground",
    },
    detail: {
      ml: "മുറികൾക്കിടയിലും മുറ്റത്തും ആത്മവിശ്വാസത്തോടെ നടക്കാൻ സഹായിക്കുന്നു.",
      en: "Balanced stride for walking comfortably around home and outside.",
    },
  },
];

const UPPER_LIMB_FREEDOMS: Array<{
  week: 1 | 2 | 3 | 4;
  title: { ml: string; en: string };
  detail: { ml: string; en: string };
}> = [
  {
    week: 1,
    title: {
      ml: "കൈയ്യിലെ മുറുക്കവും വേദനയും കുറയുന്നു",
      en: "Gentle joint awakening & stiffness relief",
    },
    detail: {
      ml: "തോൾ, കൈമുട്ട്, മണിബന്ധം എന്നിവയിലെ രക്തയോട്ടം മെച്ചപ്പെട്ട് അയവ് വരുന്നു.",
      en: "Safe active movement loosens post-cast stiffness without straining healing bone.",
    },
  },
  {
    week: 2,
    title: {
      ml: "ഭക്ഷണം കഴിക്കാനും മുഖം തുടയ്ക്കാനും എളുപ്പം",
      en: "Eating comfortably & bringing hand to face",
    },
    detail: {
      ml: "ദൈനംദിന വ്യക്തിഗത കാര്യങ്ങൾ കുറച്ച് സഹായത്തോടെ ചെയ്യാൻ തുടങ്ങാം.",
      en: "Improved bend makes eating, washing your face, and holding light items easier.",
    },
  },
  {
    week: 3,
    title: {
      ml: "വസ്ത്രം ധരിക്കാനും കപ്പ് പിടിക്കാനും ബലം",
      en: "Dressing independently & lifting a tea cup",
    },
    detail: {
      ml: "കൈയ്യിലെ നിയന്ത്രണം വർദ്ധിക്കുന്നതിനാൽ വീട്ടിലെ ചെറിയ കാര്യങ്ങൾ സ്വയം ചെയ്യാം.",
      en: "Steadier control for combing hair, buttoning clothes, and lifting light daily items.",
    },
  },
  {
    week: 4,
    title: {
      ml: "അലമാരയിലേക്ക് എത്താനും സ്വതന്ത്രമായ ഉപയോഗവും",
      en: "Reaching shelves & full everyday confidence",
    },
    detail: {
      ml: "രണ്ട് കൈകളും സ്വാഭാവികമായി ഉപയോഗിക്കാനുള്ള ആത്മവിശ്വാസം തിരികെ വരുന്നു.",
      en: "Smooth, pain-free reach and grip for normal daily routines.",
    },
  },
];

function catalogForCategory(category?: InjuryCategory) {
  if (category === "ankle_fracture") return ANKLE_FREEDOMS;
  if (
    category === "shoulder_rehab" ||
    category === "elbow_rehab" ||
    category === "wrist_colles"
  ) {
    return UPPER_LIMB_FREEDOMS;
  }
  return LOWER_LIMB_FREEDOMS;
}

export function getLifeBackFreedoms(
  patient: Patient,
  evalData: MilestoneEvaluation
): LifeBackFreedom[] {
  const base = catalogForCategory(patient.injuryCategory);
  return base.map((item) => {
    const wkState = evalData.weeks.find((w) => w.week === item.week);
    const unlocked =
      wkState?.status === "completed" ||
      wkState?.status === "ready_to_advance" ||
      (item.week === 1 && evalData.totalSessions >= 1);
    const isCurrentFocus = item.week === evalData.activeWeek;
    return {
      ...item,
      unlocked,
      isCurrentFocus,
    };
  });
}

export function buildMotivationGuide(
  patient: Patient,
  _plan: Plan,
  lastSession: Session,
  allSessions: Session[],
  evalData: MilestoneEvaluation
): MotivationGuideData {
  const freedoms = getLifeBackFreedoms(patient, evalData);
  const activeFreedom =
    freedoms.find((f) => f.isCurrentFocus) ?? freedoms[0];
  const nextFreedom =
    freedoms.find((f) => f.week === evalData.activeWeek + 1) ?? null;

  const doneReps = lastSession.logs.reduce((n, l) => n + l.completedReps, 0);
  const todayPeak = lastSession.logs.reduce((m, l) => Math.max(m, l.peakAngle), 0);
  const firstPeak =
    allSessions[0]?.logs.reduce((m, l) => Math.max(m, l.peakAngle), 0) ?? 0;
  const romGain = Math.max(0, Math.round(todayPeak - firstPeak));

  // Weekly safe rhythm (last 7 days) honors rest days as Healing Days
  const sevenDaysAgo = Date.now() - 7 * 864e5;
  const safeThisWeek = allSessions.filter(
    (s) => s.startedAt >= sevenDaysAgo && !s.redFlag
  ).length;
  const weeklyGoal = 3;
  const restDaysHonored = Math.max(0, Math.min(4, 7 - safeThisWeek));

  const rhythmLine =
    safeThisWeek >= weeklyGoal
      ? {
          ml: `ഈ ആഴ്ച ${safeThisWeek} സുരക്ഷിത സെഷനുകൾ പൂർത്തിയാക്കി. ഇടയ്ക്കുള്ള വിശ്രമ ദിവസങ്ങൾ എല്ലുകൾ കൂടാൻ സഹായിക്കുന്നു.`,
          en: `${safeThisWeek} safe sessions completed this week. Rest days between sessions are healing days, never lost streaks.`,
        }
      : {
          ml: `ഈ ആഴ്ച ${safeThisWeek}/${weeklyGoal} സുരക്ഷിത സെഷനുകൾ ആയി. തിടുക്കമില്ല, വിശ്രമവും ചികിത്സയുടെ ഭാഗമാണ്.`,
          en: `${safeThisWeek} of ${weeklyGoal} safe sessions this week. No pressure for daily streaks; rest days help bone heal.`,
        };

  if (lastSession.redFlag) {
    const headline = {
      ml: "സുരക്ഷിത തീരുമാനം: നിങ്ങളുടെ ശരീരത്തെ ശ്രദ്ധിച്ചു",
      en: "Smart safety stop: you protected your healing",
    };
    const whyTodayMattered = {
      ml: "വേദന കൂടിയപ്പോൾ വ്യായാമം നിർത്തിയത് ധീരവും ബുദ്ധിപരവുമായ തീരുമാനമാണ്. ഒടിഞ്ഞ എല്ലിന് സംരക്ഷണം നൽകുന്നത് തന്നെയാണ് യഥാർത്ഥ പുരോഗതി.",
      en: "Stopping when pain rose is a smart clinical choice. Protecting healing bone and tissue keeps your long-term recovery on track.",
    };
    const postSessionTips: RecoveryCareTip[] = [
      {
        title: { ml: "വിശ്രമവും ഉയർത്തി വയ്ക്കലും", en: "Rest & gentle elevation" },
        body: {
          ml: "പരിക്കേറ്റ ഭാഗം തലയിണയിൽ സുഖമായി ഉയർത്തി വച്ച് വിശ്രമിക്കുക. തിരുമ്മുകയോ ബലമായി വലിക്കുകയോ ചെയ്യരുത്.",
          en: "Support the limb comfortably on a pillow and let swelling settle. Avoid deep massage or forceful stretching.",
        },
      },
      {
        title: { ml: "ഫിസിയോതെറാപ്പിസ്റ്റിനെ അറിയിക്കുക", en: "Share today's note with your physio" },
        body: {
          ml: "താഴെയുള്ള PDF റിപ്പോർട്ട് അയച്ചാൽ വേദനയുടെ വിവരം കൃത്യമായി ഡോക്ടർക്ക് കാണാം.",
          en: "Send the PDF report below so your physiotherapist sees exactly where discomfort happened.",
        },
      },
      {
        title: { ml: "വേദന ശമിച്ച ശേഷം മാത്രം വീണ്ടും", en: "Resume only when calm" },
        body: {
          ml: "ഇന്ന് വിശ്രമ ദിനമായി കരുതുക. വേദന കുറഞ്ഞ ശേഷം ചെറിയ അളവിൽ വീണ്ടും തുടങ്ങാം.",
          en: "Treat today as a healing rest day. Resume gently once discomfort settles or after physio advice.",
        },
      },
    ];
    return {
      safetyProtected: true,
      headline,
      whyTodayMattered,
      weeklyRhythm: { safeThisWeek, weeklyGoal, restDaysHonored, line: rhythmLine },
      freedoms,
      activeFreedom,
      nextFreedom,
      postSessionTips,
      spokenScript: {
        ml: `${headline.ml}. ${whyTodayMattered.ml}`,
        en: `${headline.en}. ${whyTodayMattered.en}`,
      },
    };
  }

  const painImproved = lastSession.painAfter < lastSession.painBefore;
  const painSteady = lastSession.painAfter <= lastSession.painBefore;

  const headline = evalData.canAdvance
    ? {
        ml: `അഭിനന്ദനങ്ങൾ ${patient.name}! ആഴ്ച ${evalData.activeWeek} ലക്ഷ്യം പൂർത്തിയായി`,
        en: `Well done, ${patient.name}: Week ${evalData.activeWeek} milestone cleared`,
      }
    : romGain >= 5
    ? {
        ml: `ശരീരം കൂടുതൽ ശക്തമാകുന്നു (+${romGain}° ചലന വളർച്ച)`,
        en: `Visible recovery: +${romGain}° smoother joint range`,
      }
    : {
        ml: `നന്നായി ചെയ്തു ${patient.name}! ഇന്നത്തെ ശ്രമം ഫലം കാണുന്നു`,
        en: `Steady progress, ${patient.name}: today's effort counts`,
      };

  const whyTodayMattered = {
    ml: `${
      doneReps > 0
        ? `ഇന്ന് ${doneReps} തവണ സുരക്ഷിതമായി പൂർത്തിയാക്കി.`
        : "ഇന്ന് വേദന പരിശോധിച്ച് സുരക്ഷിതമായി രേഖപ്പെടുത്തി."
    }${
      todayPeak > 0 ? ` നിങ്ങളുടെ സന്ധി ${todayPeak}° വരെ ചലിച്ചു.` : ""
    } ${
      painImproved
        ? `വേദന ${lastSession.painBefore}-ൽ നിന്ന് ${lastSession.painAfter} ആയി കുറഞ്ഞു.`
        : painSteady
        ? "വേദന കൂടാതെ നിയന്ത്രണത്തിൽ നിന്നു."
        : "അടുത്ത തവണ അൽപം കൂടി പതുക്കെ ചെയ്യാം."
    } ഇത് "${activeFreedom.title.ml}" എന്ന ദൈനംദിന സ്വാതന്ത്ര്യത്തിലേക്ക് നിങ്ങളെ അടുപ്പിക്കുന്നു.`,
    en: `${
      doneReps > 0
        ? `You completed ${doneReps} controlled reps today`
        : "You checked in safely and logged your pain today"
    }${
      todayPeak > 0 ? ` and reached ${todayPeak}° peak motion` : ""
    }. ${
      painImproved
        ? `Pain eased from ${lastSession.painBefore} down to ${lastSession.painAfter}.`
        : painSteady
        ? "Pain stayed calm and controlled throughout."
        : "Take the next session a shade slower and gentler."
    } Every safe session brings you closer to: ${activeFreedom.title.en}.`,
  };

  const postSessionTips: RecoveryCareTip[] = [
    {
      title: { ml: "10 മിനിറ്റ് വിശ്രമവും വെള്ളവും", en: "10 minutes of calm rest & water" },
      body: {
        ml: "വ്യായാമം കഴിഞ്ഞ് അല്പനേരം സുഖമായി ഇരിക്കുകയോ കിടക്കുകയോ ചെയ്ത് ഒരു ഗ്ലാസ് വെള്ളം കുടിക്കുക.",
        en: "Sit or lie back comfortably for 10 minutes and hydrate so working muscles recover smoothly.",
      },
    },
    {
      title: { ml: "അല്പം തളർച്ച സാധാരണമാണ്", en: "Mild muscle warmth is expected" },
      body: {
        ml: "പ്രവർത്തിച്ച പേശികളിൽ നേരിയ ചൂടോ തളർച്ചയോ ഉണ്ടാകുന്നത് സാധാരണമാണ്. രാത്രിയിൽ കൂർത്ത വേദന വന്നാൽ നാളെ വിശ്രമിക്കാം.",
        en: "Gentle fatigue in the active muscle is normal. If sharp pain lingers tonight, honor tomorrow as a rest day.",
      },
    },
    {
      title: {
        ml: nextFreedom
          ? `അടുത്ത ലക്ഷ്യം: ${nextFreedom.title.ml}`
          : "കുടുംബത്തോടൊപ്പം സന്തോഷം പങ്കിടാം",
        en: nextFreedom
          ? `Building toward: ${nextFreedom.title.en}`
          : "Share your recovery with family",
      },
      body: {
        ml: evalData.canAdvance
          ? "ഈ ആഴ്ചയിലെ ലക്ഷ്യം പൂർത്തിയായി! തയ്യാറാകുമ്പോൾ അടുത്ത ആഴ്ച അൺലോക്ക് ചെയ്യാം."
          : "ഒരു ദിവസം വിട്ടു വിശ്രമിച്ചാലും കുഴപ്പമില്ല; ആഴ്ചയിൽ 3 സുരക്ഷിത സെഷനുകൾ മതി മികച്ച പുരോഗതിക്ക്.",
        en: evalData.canAdvance
          ? "Your weekly milestone is ready. Unlock the next stage whenever you feel ready."
          : "Three calm, safe sessions a week is plenty for strong healing; consistency beats rushing.",
      },
    },
  ];

  const spokenScript = {
    ml: `${headline.ml}. ${whyTodayMattered.ml}`,
    en: `${headline.en}. ${whyTodayMattered.en}`,
  };

  return {
    safetyProtected: false,
    headline,
    whyTodayMattered,
    weeklyRhythm: { safeThisWeek, weeklyGoal, restDaysHonored, line: rhythmLine },
    freedoms,
    activeFreedom,
    nextFreedom,
    postSessionTips,
    spokenScript,
  };
}

/**
 * Formats a warm bilingual family update and opens native share or WhatsApp.
 */
export async function shareFamilyUpdate(
  patient: Patient,
  plan: Plan,
  sessions: Session[],
  evalData: MilestoneEvaluation,
  lang: Lang
): Promise<"shared" | "whatsapp" | "copied"> {
  const latest = sessions[sessions.length - 1];
  const latestReps = latest
    ? latest.logs.reduce((n, l) => n + l.completedReps, 0)
    : 0;
  const latestPeak = latest
    ? latest.logs.reduce((m, l) => Math.max(m, l.peakAngle), 0)
    : 0;
  const freedoms = getLifeBackFreedoms(patient, evalData);
  const currentFreedom =
    freedoms.find((f) => f.isCurrentFocus) ?? freedoms[0];

  const text =
    lang === "ml"
      ? `Motive ഫിസിയോ അപ്ഡേറ്റ്\n${patient.name} (ആഴ്ച ${evalData.activeWeek}/4)\n• ഇന്നത്തെ സെഷൻ സുരക്ഷിതമായി പൂർത്തിയാക്കി (${latestReps} തവണ)${
          latestPeak > 0 ? `\n• ചലനകോൺ: ${latestPeak}°` : ""
        }${
          latest ? `\n• വേദന: ${latest.painBefore}/10 → ${latest.painAfter}/10` : ""
        }\n• ആഴ്ച പുരോഗതി: ${evalData.active.progressPct}% (${evalData.unlockedProofCount}/5 വീണ്ടെടുക്കൽ തെളിവുകൾ)\n• ലക്ഷ്യം: ${currentFreedom.title.ml}\n\nപ്രോത്സാഹനം നൽകൂ!`
      : `Motive Recovery Update\n${patient.name} (Week ${evalData.activeWeek} of 4 · ${patient.condition})\n• Completed today's rehab session safely (${latestReps} reps)${
          latestPeak > 0 ? `\n• Peak joint angle: ${latestPeak}°` : ""
        }${
          latest ? `\n• Pain check: ${latest.painBefore}/10 -> ${latest.painAfter}/10` : ""
        }\n• Week progress: ${evalData.active.progressPct}% (${evalData.unlockedProofCount}/5 clinical proofs)\n• Working toward: ${currentFreedom.title.en}\n\nSend a quick word of encouragement!`;

  if (typeof navigator !== "undefined" && navigator.share) {
    try {
      await navigator.share({
        title: `Motive · ${patient.name}`,
        text,
      });
      return "shared";
    } catch {
      /* fall through to WhatsApp link */
    }
  }

  try {
    const url = `https://wa.me/?text=${encodeURIComponent(text)}`;
    window.open(url, "_blank", "noopener,noreferrer");
    return "whatsapp";
  } catch {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      /* ignore */
    }
    return "copied";
  }
}
