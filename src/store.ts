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
import { isVoiceEnabled, setVoiceEnabled, stopSpeaking } from "./lib/voice";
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

let navTrail: Screen[] = [];
let bootPromise: Promise<void> | null = null;
let sessionBackInterceptor: (() => boolean) | null = null;

function isLabQuery(): boolean {
  return typeof window !== "undefined" && new URLSearchParams(window.location.search).has("lab");
}

function historyUrl(screen: Screen): string {
  return `${window.location.pathname}${window.location.search}#${screen}`;
}

function rootScreenFor(account: UserAccount | null): Screen {
  if (!account) return "auth";
  return account.role === "physiotherapist" ? "therapist" : "home";
}

function tabScreensFor(account: UserAccount | null): Screen[] {
  if (!account) return [];
  return account.role === "physiotherapist"
    ? ["therapist", "anatomy", "progress"]
    : ["home", "therapist", "anatomy", "progress"];
}

function writeHistory(screen: Screen, mode: "push" | "replace"): void {
  if (typeof window === "undefined" || isLabQuery()) return;
  if (mode === "replace") {
    if (navTrail.length === 0) navTrail = [screen];
    else navTrail[navTrail.length - 1] = screen;
    window.history.replaceState(
      { motiveScreen: screen, motiveIndex: navTrail.length - 1 },
      "",
      historyUrl(screen)
    );
    return;
  }
  navTrail = [...navTrail, screen];
  window.history.pushState(
    { motiveScreen: screen, motiveIndex: navTrail.length - 1 },
    "",
    historyUrl(screen)
  );
}

export function setSessionBackInterceptor(fn: (() => boolean) | null): void {
  sessionBackInterceptor = fn;
}

export function handleHistoryPop(rawState: unknown): void {
  if (typeof window === "undefined" || isLabQuery()) return;
  const st = useApp.getState();
  const state = (rawState ?? {}) as { motiveScreen?: Screen; motiveIndex?: number };

  if (st.screen === "session" && sessionBackInterceptor?.()) {
    window.history.pushState(
      { motiveScreen: "session", motiveIndex: Math.max(0, navTrail.length - 1) },
      "",
      historyUrl("session")
    );
    return;
  }

  const root = rootScreenFor(st.account);
  let target: Screen = state.motiveScreen ?? root;

  // Prevent browser Back/Forward from jumping across signed-in/out boundaries
  if (!st.account && target !== "auth") target = "auth";
  if (st.account && target === "auth") target = root;

  const targetIdx =
    typeof state.motiveIndex === "number" && state.motiveIndex >= 0
      ? state.motiveIndex
      : 0;

  if (target === st.screen && targetIdx === navTrail.length - 1) return;

  stopSpeaking();
  if (targetIdx < navTrail.length && navTrail[targetIdx] === target) {
    navTrail = navTrail.slice(0, targetIdx + 1);
  } else {
    navTrail = [target];
    window.history.replaceState(
      { motiveScreen: target, motiveIndex: 0 },
      "",
      historyUrl(target)
    );
  }

  useApp.setState({
    screen: target,
    editingCase: target === "case_new" ? st.editingCase : false,
  });
}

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
    if (get().booted) return;
    if (bootPromise) return bootPromise;
    bootPromise = (async () => {
      const id = getStoredAccountId();
      if (!id) {
        navTrail = ["auth"];
        writeHistory("auth", "replace");
        set({ booted: true, screen: "auth" });
        return;
      }
      const acc = await db.accounts.get(id);
      if (!acc) {
        setStoredAccountId(null);
        navTrail = ["auth"];
        writeHistory("auth", "replace");
        set({ booted: true, screen: "auth" });
        return;
      }
      await get().completeAuth(acc);
      set({ booted: true });
    })();
    try {
      await bootPromise;
    } finally {
      bootPromise = null;
    }
  },

  completeAuth: async (acc) => {
    const activeLang = get().lang || acc.lang;
    set({ account: { ...acc, lang: activeLang }, lang: activeLang, editingCase: false });
    if (acc.role === "physiotherapist") {
      const linked = await casesForTherapistEmail(acc.email);
      const first = linked[0] ? await backfillTherapistContact(linked[0]) : null;
      const firstPlan = first?.id ? (await activePlan(first.id)) ?? null : null;
      navTrail = ["therapist"];
      writeHistory("therapist", "replace");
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
      navTrail = ["case_new"];
      writeHistory("case_new", "replace");
      set({ cases: [], patient: null, plan: null, editingCase: false, screen: "case_new" });
      return;
    }
    const owned = await Promise.all(ownedRaw.map(backfillTherapistContact));
    const latest = owned[owned.length - 1];
    const p = latest.id ? (await activePlan(latest.id)) ?? null : null;
    navTrail = ["home"];
    writeHistory("home", "replace");
    set({
      cases: owned,
      patient: latest,
      plan: p,
      editingCase: false,
      screen: "home",
    });
  },

  signOut: () => {
    stopSpeaking();
    setStoredAccountId(null);
    navTrail = ["auth"];
    writeHistory("auth", "replace");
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

  setScreen: (screen) => {
    const { screen: prev, account, editingCase } = get();
    if (screen === prev) {
      set({ editingCase: screen === "case_new" ? editingCase : false });
      return;
    }
    stopSpeaking();

    const root = rootScreenFor(account);
    const tabs = tabScreensFor(account);
    const existingIdx = navTrail.lastIndexOf(screen);

    if (prev === "session" && screen === "summary") {
      writeHistory(screen, "replace");
    } else if (prev === "case_new" && screen === root && navTrail.length <= 1) {
      navTrail = [root];
      writeHistory(root, "replace");
    } else if (existingIdx >= 0 && existingIdx < navTrail.length - 1) {
      const delta = existingIdx - (navTrail.length - 1);
      navTrail = navTrail.slice(0, existingIdx + 1);
      if (typeof window !== "undefined" && !isLabQuery() && delta < 0) {
        window.history.go(delta);
      }
    } else if (
      prev !== root &&
      tabs.includes(prev) &&
      tabs.includes(screen) &&
      navTrail.length >= 2 &&
      navTrail[navTrail.length - 2] === root
    ) {
      writeHistory(screen, "replace");
    } else {
      writeHistory(screen, "push");
    }

    set({ screen, editingCase: screen === "case_new" ? editingCase : false });
  },
  openNewCase: () => {
    if (get().screen !== "case_new") writeHistory("case_new", "push");
    set({ editingCase: false, screen: "case_new" });
  },
  openEditCase: () => {
    if (get().screen !== "case_new") writeHistory("case_new", "push");
    set({ editingCase: true, screen: "case_new" });
  },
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
  openAnatomy: (id) => {
    set({ focusExerciseId: id ?? null });
    get().setScreen("anatomy");
  },
  startSessionAt: (id) => {
    set({ focusExerciseId: id ?? null });
    get().setScreen("session");
  },
}));
