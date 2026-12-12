import type { Lang } from "../types";

type Pair = { ml: string; en: string };

/**
 * Every short UI string in Malayalam and English.
 * Voice rules: short sentences, plain wording, never "wrong" or "failed".
 */
export const S = {
  appName: { ml: "Motive", en: "Motive" },
  tagline: { ml: "ചലിക്കാനുള്ള കാരണം", en: "Guided home physiotherapy" },

  // Auth
  signIn: { ml: "സൈൻ ഇൻ", en: "Sign in" },
  signUp: { ml: "പുതിയ അക്കൗണ്ട്", en: "Create account" },
  signOut: { ml: "സൈൻ ഔട്ട്", en: "Sign out" },
  phoneLabel: { ml: "ഫോൺ നമ്പർ", en: "Phone number" },
  emailLabel: { ml: "ജിമെയിൽ വിലാസം", en: "Gmail address" },
  pinLabel: { ml: "4 അക്ക പിൻ", en: "4-digit PIN" },
  fullNameLabel: { ml: "പൂർണ്ണ പേര്", en: "Full name" },
  rolePatient: { ml: "രോഗി", en: "Patient" },
  rolePhysio: { ml: "ഫിസിയോതെറാപ്പിസ്റ്റ്", en: "Physiotherapist" },

  // Setup & Case
  welcome: { ml: "നമസ്കാരം. ഒന്ന് തുടങ്ങാം.", en: "Hello. Let's begin." },
  patientName: { ml: "രോഗിയുടെ പേര്", en: "Patient name" },
  age: { ml: "വയസ്സ്", en: "Age" },
  condition: { ml: "പരിക്ക് / ശസ്ത്രക്രിയ", en: "Injury or surgery" },
  side: { ml: "ബാധിച്ച വശം", en: "Affected side" },
  left: { ml: "ഇടത്", en: "Left" },
  right: { ml: "വലത്", en: "Right" },
  therapist: { ml: "ഫിസിയോതെറാപ്പിസ്റ്റിന്റെ പേര്", en: "Physiotherapist name" },
  save: { ml: "സേവ് ചെയ്യുക", en: "Save" },
  useTemplate: { ml: "ഒരു തുടക്ക പ്ലാൻ ഉപയോഗിക്കുക", en: "Use a starter plan" },

  // Home
  todayPlan: { ml: "ഇന്നത്തെ വ്യായാമം", en: "Today's exercises" },
  startSession: { ml: "വ്യായാമം തുടങ്ങാം", en: "Start session" },
  exercises: { ml: "വ്യായാമങ്ങൾ", en: "exercises" },
  doneToday: { ml: "ഇന്ന് പൂർത്തിയായി", en: "Completed today" },
  notDoneToday: { ml: "ഇന്ന് ബാക്കിയുള്ളത്", en: "Remaining today" },
  milestone: { ml: "അടുത്ത ലക്ഷ്യം", en: "Next milestone" },
  progress: { ml: "പുരോഗതി", en: "Progress" },
  report: { ml: "റിപ്പോർട്ട്", en: "Report" },
  help: { ml: "സഹായം", en: "Help" },

  // Pain check
  painTitle: { ml: "ഇപ്പോൾ വേദന എത്രയാണ്?", en: "How much pain do you have right now?" },
  painHint: { ml: "0 = വേദനയില്ല, 10 = അതികഠിനം", en: "0 = none, 10 = severe" },
  painBefore: { ml: "വ്യായാമത്തിന് മുൻപ്", en: "Before" },
  painAfter: { ml: "വ്യായാമത്തിന് ശേഷം", en: "After" },
  redFlagTitle: { ml: "ഇന്ന് വ്യായാമം നിർത്തുക", en: "Stop today's session" },
  redFlagBody: {
    ml: "വേദന കൂടുതലാണ്. ഇന്ന് വിശ്രമിക്കുക. ഫിസിയോതെറാപ്പിസ്റ്റിനെ ഉടൻ വിളിക്കുക.",
    en: "Pain is too high to exercise safely. Rest today and call your physiotherapist.",
  },
  callCard: { ml: "വിളിക്കുക", en: "Call" },

  // Session
  rep: { ml: "തവണ", en: "reps" },
  set: { ml: "സെറ്റ്", en: "sets" },
  of: { ml: "/", en: "/" },
  nextExercise: { ml: "അടുത്തത്", en: "Next" },
  finish: { ml: "പൂർത്തിയാക്കുക", en: "Finish session" },
  stop: { ml: "നിർത്തുക", en: "Stop" },
  skip: { ml: "ഒഴിവാക്കുക", en: "Skip" },
  showMovement: { ml: "ചലനം കാണിക്കുക", en: "Show the movement" },
  hold: { ml: "പിടിക്കുക", en: "Hold" },
  readyQuestion: { ml: "തുടങ്ങാൻ തയ്യാറാണോ?", en: "Are you ready to begin?" },

  // Feedback (spoken, short)
  good: { ml: "നല്ലത്", en: "Good" },
  aBitMore: { ml: "അൽപ്പം കൂടി", en: "A little more" },
  slowDown: { ml: "പതിയെ", en: "Move slowly" },
  tooFar: { ml: "മതി, ഇപ്പോൾ നിർത്തി താഴ്ത്തുക", en: "Stop there and return slowly" },
  keepStill: { ml: "അനങ്ങാതെ പിടിക്കുക", en: "Hold still" },
  iCantSee: { ml: "ക്യാമറയിൽ ശരീരം കാണുന്നില്ല. ഫോൺ നേരെ വെക്കുക.", en: "Cannot see joint cleanly. Adjust phone angle." },
  cameraNote: { ml: "ക്യാമറയിൽ ശരീരം പൂർണമായി കാണണം", en: "Keep your full limb in frame" },

  // Summary
  summaryTitle: { ml: "ഇന്നത്തെ ഫലം", en: "Session summary" },
  shareWithTherapist: { ml: "ഫിസിയോതെറാപ്പിസ്റ്റിന് അയക്കുക", en: "Send report to physiotherapist" },
  savePdf: { ml: "PDF റിപ്പോർട്ട് സേവ് ചെയ്യുക", en: "Save PDF report" },
  backHome: { ml: "പ്രധാന പേജ്", en: "Back to Today" },

  // Help
  helpTitle: { ml: "എന്താണ് സഹായം വേണ്ടത്?", en: "How can we help?" },
  helpApp: { ml: "ആപ്പ് ഉപയോഗം", en: "How to use the app" },
  helpExercise: { ml: "വ്യായാമ രീതി", en: "How to do this exercise" },
  helpBody: { ml: "വേദനയോ ബുദ്ധിമുട്ടോ ഉണ്ട്", en: "I feel pain or discomfort" },
  helpRecorded: { ml: "രേഖപ്പെടുത്തി. വേദനയുള്ള ഭാഗം തൊടുക.", en: "Logged. Tap where you feel discomfort." },
  close: { ml: "അടയ്ക്കുക", en: "Close" },

  // Units
  degrees: { ml: "°", en: "°" },
  seconds: { ml: "സെക്കൻഡ്", en: "s" },
} satisfies Record<string, Pair>;

export function t(key: keyof typeof S, lang: Lang): string {
  return S[key][lang];
}
