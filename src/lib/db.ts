import Dexie, { type Table } from "dexie";
import { buildMonthlyPlan } from "../data/exercises";
import type {
  FamilyVoiceNote,
  Lang,
  Patient,
  Plan,
  RehabPhase,
  Session,
  UserAccount,
} from "../types";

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
  familyVoices!: Table<FamilyVoiceNote, number>;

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
    this.version(3).stores({
      accounts: "++id, &phone, email, role",
      patients: "++id, accountId, therapistEmail, name",
      plans: "++id, patientId, createdAt",
      sessions: "++id, patientId, startedAt",
      familyVoices: "++id, patientId, createdAt",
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

export async function saveTherapistNote(patientId: number, note: string): Promise<void> {
  const clean = note.trim();
  await db.patients.update(patientId, {
    therapistNote: clean || undefined,
    therapistNoteAt: clean ? Date.now() : undefined,
  });
}

export async function familyVoicesFor(patientId: number): Promise<FamilyVoiceNote[]> {
  const rows = await db.familyVoices.where("patientId").equals(patientId).toArray();
  return rows.sort((a, b) => b.createdAt - a.createdAt);
}

export async function saveFamilyVoice(
  note: Omit<FamilyVoiceNote, "id" | "createdAt">
): Promise<FamilyVoiceNote> {
  const record: FamilyVoiceNote = {
    ...note,
    createdAt: Date.now(),
  };
  const id = await db.familyVoices.add(record);
  return { ...record, id };
}

export async function deleteFamilyVoice(id: number): Promise<void> {
  await db.familyVoices.delete(id);
}

/**
 * Seeds or reopens a realistic 18-day post-hip-fracture recovery journey
 * (Rajan Nair, age 68, Kochi) so testers and judges can immediately explore
 * ROM growth curves, pain reduction, unlocked clinical proofs, physiotherapist
 * encouragement notes, and a ready-to-unlock Week 3 milestone.
 */
export async function openSampleRecoveryCase(lang: Lang): Promise<UserAccount> {
  const demoEmail = "rajan.demo@gmail.com";
  const demoPhone = "+919847001818";
  const physioEmail = "dr.meera@gmail.com";

  let existing = await db.accounts.where("email").equals(demoEmail).first();
  if (existing?.id) {
    const cases = await casesForPatientAccount(existing.id);
    if (cases.length > 0) {
      const sampleCase = cases[0];
      if (sampleCase.id) {
        // Normalize any older inverted seated_knee_extension demo seed logs (76..86 -> 14..4 lag)
        const existingSessions = await db.sessions
          .where("patientId")
          .equals(sampleCase.id)
          .toArray();
        for (const sess of existingSessions) {
          let changed = false;
          const fixedLogs = sess.logs.map((l) => {
            if (l.exerciseId === "seated_knee_extension" && l.peakAngle > 55) {
              changed = true;
              return { ...l, peakAngle: Math.max(0, 90 - l.peakAngle) };
            }
            return l;
          });
          if (changed && sess.id) {
            await db.sessions.update(sess.id, { logs: fixedLogs });
          }
        }
      }
      setStoredAccountId(existing.id);
      await db.accounts.update(existing.id, { lang });
      return { ...existing, lang };
    }
  }

  // Ensure linked demo physiotherapist account exists too
  const existingPhysio = await db.accounts.where("email").equals(physioEmail).first();
  if (!existingPhysio) {
    await db.accounts.add({
      role: "physiotherapist",
      name: "Dr. Meera Menon (Kochi Ortho Rehab)",
      phone: "+919847009900",
      email: physioEmail,
      pin: "1234",
      lang,
      createdAt: Date.now() - 25 * 864e5,
    });
  }

  if (!existing) {
    const accId = await db.accounts.add({
      role: "patient",
      name: "Rajan Nair",
      phone: demoPhone,
      email: demoEmail,
      pin: "1234",
      lang,
      createdAt: Date.now() - 20 * 864e5,
    });
    existing = (await db.accounts.get(accId))!;
  }

  const surgeryDate = new Date(Date.now() - 21 * 864e5).toISOString().slice(0, 10);
  const patientId = await db.patients.add({
    accountId: existing.id!,
    name: "Rajan Nair",
    nameEn: "Rajan Nair",
    age: 68,
    lang,
    injuryCategory: "hip_fracture",
    condition: "Hip fracture - post surgery (ORIF)",
    surgeryDate,
    affectedSide: "right",
    phase: "mobilization",
    therapistEmail: physioEmail,
    therapistName: "Dr. Meera Menon",
    therapistPhone: "+919847009900",
    therapistNote:
      lang === "ml"
        ? "രാജൻ ചേട്ടാ, ഈ ആഴ്ച മുട്ട് വളയ്ക്കൽ 64° വരെ എത്തിയത് വളരെ നല്ല പുരോഗതിയാണ്. കുതികാൽ വലിച്ചിഴയ്ക്കുമ്പോൾ തിടുക്കപ്പെടാതെ പതുക്കെ ചെയ്യണേ."
        : "Great steady progress this week, Mr. Rajan: reaching 64 deg knee bend with calm pain scores is right on schedule. Keep heel slides slow and smooth.",
    therapistNoteAt: Date.now() - 864e5,
  });

  const monthly = buildMonthlyPlan("hip_fracture", lang);
  const week2 = monthly.weeklySchedule.find((w) => w.week === 2) ?? monthly.weeklySchedule[1];

  await db.plans.add({
    patientId,
    therapistName: "Dr. Meera Menon",
    therapistEmail: physioEmail,
    createdAt: Date.now() - 18 * 864e5,
    reviewAt: Date.now() + 4 * 864e5,
    activeWeek: 2,
    weeklySchedule: monthly.weeklySchedule,
    items: week2.items,
    milestone: week2.milestone[lang],
  });

  // Seed 6 realistic progressive sessions (3 in Week 1 + 3 in Week 2 -> Week 3 ready to unlock!)
  const sessionSpecs = [
    { daysAgo: 17, painBefore: 6, painAfter: 6, anklePeak: 10, heelPeak: 28, extPeak: 14, quality: 0.72 },
    { daysAgo: 14, painBefore: 5, painAfter: 5, anklePeak: 12, heelPeak: 35, extPeak: 12, quality: 0.78 },
    { daysAgo: 11, painBefore: 5, painAfter: 4, anklePeak: 14, heelPeak: 43, extPeak: 10, quality: 0.84 },
    { daysAgo: 7, painBefore: 4, painAfter: 4, anklePeak: 15, heelPeak: 51, extPeak: 8, quality: 0.86 },
    { daysAgo: 4, painBefore: 3, painAfter: 3, anklePeak: 17, heelPeak: 58, extPeak: 6, quality: 0.91 },
    { daysAgo: 1, painBefore: 3, painAfter: 2, anklePeak: 18, heelPeak: 64, extPeak: 4, quality: 0.94 },
  ];

  for (const s of sessionSpecs) {
    const startedAt = Date.now() - s.daysAgo * 864e5;
    await db.sessions.add({
      patientId,
      startedAt,
      endedAt: startedAt + 14 * 60 * 1000,
      painBefore: s.painBefore,
      painAfter: s.painAfter,
      redFlag: false,
      logs: [
        {
          exerciseId: "ankle_pump",
          plannedReps: 30,
          completedReps: 30,
          targetReps: 30,
          peakAngle: s.anklePeak,
          quality: s.quality,
          skipped: false,
          reps: [],
        },
        {
          exerciseId: "quad_set",
          plannedReps: 20,
          completedReps: 20,
          targetReps: 20,
          peakAngle: 0,
          quality: s.quality,
          skipped: false,
          reps: [],
        },
        {
          exerciseId: "heel_slide",
          plannedReps: 20,
          completedReps: 20,
          targetReps: 20,
          peakAngle: s.heelPeak,
          quality: s.quality,
          skipped: false,
          reps: [],
        },
        {
          exerciseId: "seated_knee_extension",
          plannedReps: 20,
          completedReps: 20,
          targetReps: 20,
          peakAngle: s.extPeak,
          quality: s.quality,
          skipped: false,
          reps: [],
        },
      ],
    });
  }

  setStoredAccountId(existing.id!);
  return { ...existing, lang };
}

export async function linkCaseTherapist(
  patientId: number,
  therapistEmail: string,
  therapistName?: string,
  therapistPhone?: string
): Promise<void> {
  const norm = normalizeEmail(therapistEmail);
  const found = norm ? await findPhysioByEmail(norm) : undefined;
  const cleanPhone = therapistPhone?.trim() || found?.phone;
  await db.patients.update(patientId, {
    therapistEmail: norm || undefined,
    therapistName: therapistName?.trim() || found?.name || norm || "Physiotherapist",
    therapistPhone: cleanPhone || undefined,
  });
}

export async function updateCaseDetails(
  patientId: number,
  patch: Partial<Patient>
): Promise<Patient | undefined> {
  await db.patients.update(patientId, patch);
  return db.patients.get(patientId);
}

export async function backfillTherapistContact(p: Patient): Promise<Patient> {
  if (!p.id || !p.therapistEmail || p.therapistPhone) return p;
  const found = await findPhysioByEmail(p.therapistEmail);
  if (!found?.phone) return p;
  const patch = {
    therapistPhone: found.phone,
    therapistName: p.therapistName || found.name,
  };
  await db.patients.update(p.id, patch);
  return { ...p, ...patch };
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
