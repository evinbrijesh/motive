import Dexie, { type Table } from "dexie";
import type { Patient, Plan, RehabPhase, Session, UserAccount } from "../types";

const ACTIVE_USER_KEY = "motive_active_account_id";

/**
 * Local-first clinical database (IndexedDB via Dexie).
 * Supports multi-account sign-in/sign-out, Patient <-> Physiotherapist linking
 * via normalized Gmail, immobilization/mobilization gating, monthly plans, and logs.
 */
class MotiveDB extends Dexie {
  accounts!: Table<UserAccount, number>;
  patients!: Table<Patient, number>;
  plans!: Table<Plan, number>;
  sessions!: Table<Session, number>;

  constructor() {
    super("motive");
    this.version(1).stores({
      patients: "++id, name",
      plans: "++id, patientId, createdAt",
      sessions: "++id, patientId, startedAt",
    });
    this.version(2).stores({
      accounts: "++id, &phone, email, role",
      patients: "++id, accountId, therapistEmail, name",
      plans: "++id, patientId, createdAt",
      sessions: "++id, patientId, startedAt",
    });
  }
}

export const db = new MotiveDB();

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string): string {
  return phone.replace(/[\s\-()]/g, "").trim();
}

export function getStoredAccountId(): number | null {
  try {
    const raw = localStorage.getItem(ACTIVE_USER_KEY);
    if (!raw) return null;
    const n = Number(raw);
    return Number.isFinite(n) && n > 0 ? n : null;
  } catch {
    return null;
  }
}

export function setStoredAccountId(id: number | null): void {
  try {
    if (id === null) localStorage.removeItem(ACTIVE_USER_KEY);
    else localStorage.setItem(ACTIVE_USER_KEY, String(id));
  } catch {
    /* ignore storage failures */
  }
}

export async function signUpAccount(
  input: Omit<UserAccount, "id" | "createdAt">
): Promise<{ account?: UserAccount; error?: string }> {
  const phone = normalizePhone(input.phone);
  const email = normalizeEmail(input.email);
  if (!input.name.trim()) return { error: "Please enter your full name." };
  if (phone.length < 7) return { error: "Enter a valid phone number." };
  if (!email.includes("@")) return { error: "Enter a valid Gmail address." };
  if (input.pin.trim().length < 4) return { error: "PIN must be at least 4 characters." };

  const existingPhone = await db.accounts.where("phone").equals(phone).first();
  if (existingPhone) {
    return { error: "An account with this phone number already exists. Please sign in." };
  }
  const existingEmail = await db.accounts.where("email").equals(email).first();
  if (existingEmail) {
    return { error: "An account with this Gmail already exists. Please sign in." };
  }

  const record: UserAccount = {
    role: input.role,
    name: input.name.trim(),
    phone,
    email,
    pin: input.pin.trim(),
    lang: input.lang,
    createdAt: Date.now(),
  };
  const id = await db.accounts.add(record);
  setStoredAccountId(id);
  return { account: { ...record, id } };
}

export async function signInAccount(
  identifier: string,
  pin: string
): Promise<{ account?: UserAccount; error?: string }> {
  const raw = identifier.trim();
  const cleanPin = pin.trim();
  if (!raw || !cleanPin) {
    return { error: "Enter your phone number or Gmail and your PIN." };
  }

  let acc: UserAccount | undefined;
  if (raw.includes("@")) {
    acc = await db.accounts.where("email").equals(normalizeEmail(raw)).first();
  } else {
    acc = await db.accounts.where("phone").equals(normalizePhone(raw)).first();
  }
  if (!acc) return { error: "No account matches that phone number or Gmail." };
  if (acc.pin !== cleanPin) return { error: "Incorrect PIN. Please try again." };

  setStoredAccountId(acc.id!);
  return { account: acc };
}

export async function findPhysioByEmail(email: string): Promise<UserAccount | undefined> {
  const norm = normalizeEmail(email);
  if (!norm) return undefined;
  const all = await db.accounts.where("email").equals(norm).toArray();
  return all.find((a) => a.role === "physiotherapist");
}

export async function casesForPatientAccount(accountId: number): Promise<Patient[]> {
  return db.patients.where("accountId").equals(accountId).toArray();
}

export async function casesForTherapistEmail(email: string): Promise<Patient[]> {
  const norm = normalizeEmail(email);
  if (!norm) return [];
  return db.patients.where("therapistEmail").equals(norm).toArray();
}

export async function updateCasePhase(patientId: number, phase: RehabPhase): Promise<void> {
  await db.patients.update(patientId, { phase });
}

export async function linkCaseTherapist(
  patientId: number,
  therapistEmail: string,
  therapistName?: string
): Promise<void> {
  const norm = normalizeEmail(therapistEmail);
  const found = await findPhysioByEmail(norm);
  await db.patients.update(patientId, {
    therapistEmail: norm,
    therapistName: therapistName?.trim() || found?.name || norm,
    therapistPhone: found?.phone,
  });
}

export async function activePlan(patientId: number): Promise<Plan | undefined> {
  const plans = await db.plans.where("patientId").equals(patientId).toArray();
  return plans.sort((a, b) => b.createdAt - a.createdAt)[0];
}

export async function sessionsFor(patientId: number, days = 30): Promise<Session[]> {
  const since = Date.now() - days * 864e5;
  const all = await db.sessions.where("patientId").equals(patientId).toArray();
  return all.filter((s) => s.startedAt >= since).sort((a, b) => a.startedAt - b.startedAt);
}

export async function sessionsToday(patientId: number): Promise<Session[]> {
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const all = await db.sessions.where("patientId").equals(patientId).toArray();
  return all.filter((s) => s.startedAt >= start.getTime());
}

/** Full local export, for backup or moving to a new phone. */
export async function exportAll(patientId: number): Promise<string> {
  const [patient, plans, sessions] = await Promise.all([
    db.patients.get(patientId),
    db.plans.where("patientId").equals(patientId).toArray(),
    db.sessions.where("patientId").equals(patientId).toArray(),
  ]);
  return JSON.stringify({ version: 2, patient, plans, sessions }, null, 2);
}
