import { create } from "zustand";
import {
  activePlan,
  backfillTherapistContact,
  casesForPatientAccount,
  casesForTherapistEmail,
  db,
  getStoredAccountId,
  openSampleRecoveryCase,
  setStoredAccountId,
} from "./lib/db";
import { advancePlanToWeek } from "./lib/milestones";
import { isVoiceEnabled, setVoiceEnabled } from "./lib/voice";
import type { ExerciseId, Lang, Patient, Plan, Session, UserAccount } from "./types";

const SENIOR_MODE_KEY = "motive_senior_mode";
const LANG_PREF_KEY = "motive_lang_pref";

function readSeniorMode(): boolean {
  try {
    return localStorage.getItem(SENIOR_MODE_KEY) === "1";
  } catch {
    return false;
  }
}

function readInitialLang(): Lang {
  try {
    const raw = localStorage.getItem(LANG_PREF_KEY);
    if (raw === "ml" || raw === "en") return raw;
    if (typeof navigator !== "undefined" && navigator.language?.toLowerCase().startsWith("ml")) {
      return "ml";
    }
  } catch {
    /* ignore storage errors */
  }
  return "en";
}

export type Screen =
  | "auth"
  | "case_new"
  | "home"
  | "anatomy"
  | "session"
  | "summary"
  | "progress"
  | "therapist";

interface AppState {
  booted: boolean;
  account: UserAccount | null;
  cases: Patient[];
  patient: Patient | null;
  plan: Plan | null;
  screen: Screen;
  lang: Lang;
  voiceEnabled: boolean;
  seniorMode: boolean;
  lastSession: Session | null;
  endedEarly: boolean;
  focusExerciseId: ExerciseId | null;
  editingCase: boolean;

  bootstrap: () => Promise<void>;
  completeAuth: (acc: UserAccount) => Promise<void>;
  signOut: () => void;
  selectCase: (p: Patient) => Promise<void>;
  refreshCases: () => Promise<void>;
  setScreen: (s: Screen) => void;
  openNewCase: () => void;
  openEditCase: () => void;
  setPatient: (p: Patient) => void;
  setPlan: (p: Plan) => void;
  setLang: (l: Lang) => void;
  toggleVoice: () => void;
  toggleSeniorMode: () => void;
  loadSampleCase: () => Promise<void>;
  advanceMilestoneWeek: (targetWeek: 1 | 2 | 3 | 4) => Promise<void>;
  setLastSession: (s: Session, endedEarly?: boolean) => void;
  openAnatomy: (id?: ExerciseId) => void;
  startSessionAt: (id?: ExerciseId) => void;
}

export const useApp = create<AppState>((set, get) => ({
  booted: false,
  account: null,
  cases: [],
  patient: null,
  plan: null,
  screen: "auth",
  lang: readInitialLang(),
  voiceEnabled: isVoiceEnabled(),
  seniorMode: readSeniorMode(),
  lastSession: null,
  endedEarly: false,
  focusExerciseId: null,
  editingCase: false,

  bootstrap: async () => {
    const id = getStoredAccountId();
    if (!id) {
      set({ booted: true, screen: "auth" });
      return;
    }
    const acc = await db.accounts.get(id);
    if (!acc) {
      setStoredAccountId(null);
      set({ booted: true, screen: "auth" });
      return;
    }
    await get().completeAuth(acc);
    set({ booted: true });
  },

  completeAuth: async (acc) => {
    const activeLang = get().lang || acc.lang;
    set({ account: { ...acc, lang: activeLang }, lang: activeLang, editingCase: false });
    if (acc.role === "physiotherapist") {
      const linked = await casesForTherapistEmail(acc.email);
      const first = linked[0] ? await backfillTherapistContact(linked[0]) : null;
      const firstPlan = first?.id ? (await activePlan(first.id)) ?? null : null;
      set({
        cases: linked,
        patient: first,
        plan: firstPlan,
        screen: "therapist",
      });
      return;
    }

    const ownedRaw = await casesForPatientAccount(acc.id!);
    if (!ownedRaw.length) {
      set({ cases: [], patient: null, plan: null, editingCase: false, screen: "case_new" });
      return;
    }
    const owned = await Promise.all(ownedRaw.map(backfillTherapistContact));
    const latest = owned[owned.length - 1];
    const p = latest.id ? (await activePlan(latest.id)) ?? null : null;
    set({
      cases: owned,
      patient: latest,
      plan: p,
      editingCase: false,
      screen: "home",
    });
  },

  signOut: () => {
    setStoredAccountId(null);
    set({
      account: null,
      cases: [],
      patient: null,
      plan: null,
      lastSession: null,
      endedEarly: false,
      focusExerciseId: null,
      editingCase: false,
      screen: "auth",
    });
  },

  selectCase: async (p) => {
    const hydrated = await backfillTherapistContact(p);
    const pPlan = hydrated.id ? (await activePlan(hydrated.id)) ?? null : null;
    set({ patient: hydrated, plan: pPlan });
  },

  refreshCases: async () => {
    const { account, patient } = get();
    if (!account?.id) return;
    const rawList =
      account.role === "physiotherapist"
        ? await casesForTherapistEmail(account.email)
        : await casesForPatientAccount(account.id);
    const list = await Promise.all(rawList.map(backfillTherapistContact));
    const current =
      (patient?.id ? list.find((c) => c.id === patient.id) : undefined) ??
      list[0] ??
      null;
    const p = current?.id ? (await activePlan(current.id)) ?? null : null;
    set({ cases: list, patient: current, plan: p });
  },

  setScreen: (screen) =>
    set({ screen, editingCase: screen === "case_new" ? get().editingCase : false }),
  openNewCase: () => set({ editingCase: false, screen: "case_new" }),
  openEditCase: () => set({ editingCase: true, screen: "case_new" }),
  setPatient: (patient) => set({ patient }),
  setPlan: (plan) => set({ plan }),
  setLang: (lang) => {
    try {
      localStorage.setItem(LANG_PREF_KEY, lang);
    } catch {
      /* ignore */
    }
    set({ lang });
  },
  toggleVoice: () => {
    const next = !get().voiceEnabled;
    setVoiceEnabled(next);
    set({ voiceEnabled: next });
  },
  toggleSeniorMode: () => {
    const next = !get().seniorMode;
    try {
      localStorage.setItem(SENIOR_MODE_KEY, next ? "1" : "0");
    } catch {
      /* ignore storage errors */
    }
    set({ seniorMode: next });
  },
  loadSampleCase: async () => {
    const acc = await openSampleRecoveryCase(get().lang);
    await get().completeAuth(acc);
  },
  advanceMilestoneWeek: async (targetWeek) => {
    const { plan, lang } = get();
    if (!plan) return;
    const updated = await advancePlanToWeek(plan, targetWeek, lang);
    set({ plan: updated });
  },
  setLastSession: (lastSession, endedEarly = false) =>
    set({ lastSession, endedEarly }),
  openAnatomy: (id) => set({ focusExerciseId: id ?? null, screen: "anatomy" }),
  startSessionAt: (id) => set({ focusExerciseId: id ?? null, screen: "session" }),
}));
