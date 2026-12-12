import { create } from "zustand";
import {
  activePlan,
  casesForPatientAccount,
  casesForTherapistEmail,
  db,
  getStoredAccountId,
  setStoredAccountId,
} from "./lib/db";
import type { ExerciseId, Lang, Patient, Plan, Session, UserAccount } from "./types";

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
  lastSession: Session | null;
  endedEarly: boolean;
  focusExerciseId: ExerciseId | null;

  bootstrap: () => Promise<void>;
  completeAuth: (acc: UserAccount) => Promise<void>;
  signOut: () => void;
  selectCase: (p: Patient) => Promise<void>;
  refreshCases: () => Promise<void>;
  setScreen: (s: Screen) => void;
  setPatient: (p: Patient) => void;
  setPlan: (p: Plan) => void;
  setLang: (l: Lang) => void;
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
  lang: "en",
  lastSession: null,
  endedEarly: false,
  focusExerciseId: null,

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
    set({ account: acc, lang: acc.lang });
    if (acc.role === "physiotherapist") {
      const linked = await casesForTherapistEmail(acc.email);
      const first = linked[0] ?? null;
      const firstPlan = first?.id ? (await activePlan(first.id)) ?? null : null;
      set({
        cases: linked,
        patient: first,
        plan: firstPlan,
        screen: "therapist",
      });
      return;
    }

    const owned = await casesForPatientAccount(acc.id!);
    if (!owned.length) {
      set({ cases: [], patient: null, plan: null, screen: "case_new" });
      return;
    }
    const latest = owned[owned.length - 1];
    const p = latest.id ? (await activePlan(latest.id)) ?? null : null;
    set({
      cases: owned,
      patient: latest,
      plan: p,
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
      screen: "auth",
    });
  },

  selectCase: async (p) => {
    const pPlan = p.id ? (await activePlan(p.id)) ?? null : null;
    set({ patient: p, plan: pPlan });
  },

  refreshCases: async () => {
    const { account, patient } = get();
    if (!account?.id) return;
    const list =
      account.role === "physiotherapist"
        ? await casesForTherapistEmail(account.email)
        : await casesForPatientAccount(account.id);
    const current =
      (patient?.id ? list.find((c) => c.id === patient.id) : undefined) ??
      list[0] ??
      null;
    const p = current?.id ? (await activePlan(current.id)) ?? null : null;
    set({ cases: list, patient: current, plan: p });
  },

  setScreen: (screen) => set({ screen }),
  setPatient: (patient) => set({ patient }),
  setPlan: (plan) => set({ plan }),
  setLang: (lang) => set({ lang }),
  setLastSession: (lastSession, endedEarly = false) =>
    set({ lastSession, endedEarly }),
  openAnatomy: (id) => set({ focusExerciseId: id ?? null, screen: "anatomy" }),
  startSessionAt: (id) => set({ focusExerciseId: id ?? null, screen: "session" }),
}));
