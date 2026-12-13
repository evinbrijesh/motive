/**
 * Motive domain model.
 *
 * Design rule: the app never prescribes or diagnoses. A physiotherapist clears
 * the mobilization phase and sets or edits the monthly rehabilitation plan;
 * Motive delivers, measures, and reports it.
 */

export type Lang = "ml" | "en";

export type UserRole = "patient" | "physiotherapist";

export type RehabPhase = "immobilization" | "mobilization";

export type InjuryCategory =
  | "hip_fracture"
  | "knee_rehab"
  | "ankle_fracture"
  | "shoulder_rehab"
  | "elbow_rehab"
  | "wrist_colles";

export type ExerciseId =
  | "ankle_pump"
  | "quad_set"
  | "isometric_adduction"
  | "heel_slide"
  | "terminal_knee_extension"
  | "seated_knee_extension"
  | "sit_to_stand"
  | "side_lying_hip_abduction"
  | "standing_hip_abduction"
  | "heel_raise"
  | "elbow_flexion"
  | "shoulder_abduction"
  | "wrist_extension";

export type Position = "lying_supine" | "lying_side" | "seated" | "standing";

/** What the camera actually measures. */
export type MeasureKind =
  | "knee_flexion"
  | "knee_extension_deficit"
  | "hip_abduction"
  | "ankle_pump"
  | "heel_raise"
  | "elbow_flexion"
  | "shoulder_abduction"
  | "wrist_extension";

/** Which side of the body is being measured. */
export type Side = "left" | "right";

export interface UserAccount {
  id?: number;
  role: UserRole;
  name: string;
  phone: string;
  /** Lowercase Gmail used to link patients with their physiotherapist. */
  email: string;
  pin: string;
  lang: Lang;
  createdAt: number;
}

export interface AngleRule {
  measure: MeasureKind;
  restAngle: number;
  targetAngle: number;
  safeLimit: number;
  holdSeconds: number;
  tolerance: number;
}

export interface Exercise {
  id: ExerciseId;
  name: { ml: string; en: string };
  position: Position;
  side: Side;
  angle: AngleRule;
  defaultReps: number;
  sets: number;
  setup: { ml: string; en: string };
  cues: { ml: string[]; en: string[] };
  safety: { ml: string; en: string };
  description: { ml: string; en: string };
  bodyPart: "knee" | "hip" | "ankle" | "shoulder" | "elbow" | "wrist";
}

export interface PlanItem {
  exerciseId: ExerciseId;
  reps: number;
  sets: number;
  targetAngle?: number;
  safeLimit?: number;
  side?: Side;
}

export interface MonthlyWeekPlan {
  week: 1 | 2 | 3 | 4;
  focus: { ml: string; en: string };
  milestone: { ml: string; en: string };
  items: PlanItem[];
}

export interface Plan {
  id?: number;
  patientId: number;
  therapistName: string;
  therapistEmail?: string;
  createdAt: number;
  reviewAt: number;
  activeWeek?: 1 | 2 | 3 | 4;
  weeklySchedule?: MonthlyWeekPlan[];
  items: PlanItem[];
  milestone: string;
}

export interface MedicalDocument {
  name: string;
  mimeType: string;
  uploadedAt: number;
  dataUrl?: string;
  summaryText?: string;
}

export interface Patient {
  id?: number;
  accountId?: number;
  name: string;
  nameEn?: string;
  age: number;
  lang: Lang;
  injuryCategory?: InjuryCategory;
  condition: string;
  surgeryDate: string;
  affectedSide: Side;
  /** Safety gate: exercises run only in mobilization phase, never immobilization. */
  phase: RehabPhase;
  therapistEmail?: string;
  therapistName?: string;
  therapistPhone?: string;
  therapistNote?: string;
  therapistNoteAt?: number;
  medicalDoc?: MedicalDocument;
}

export interface FamilyVoiceNote {
  id?: number;
  patientId: number;
  senderName: string;
  relation: string;
  audioDataUrl: string;
  durationSec: number;
  createdAt: number;
}

export interface RepResult {
  index: number;
  peakAngle: number;
  reachedTarget: boolean;
  durationMs: number;
}

export interface ExerciseLog {
  exerciseId: ExerciseId;
  plannedReps: number;
  completedReps: number;
  targetReps: number;
  peakAngle: number;
  quality: number;
  skipped: boolean;
  reps: RepResult[];
}

export interface Session {
  id?: number;
  patientId: number;
  startedAt: number;
  endedAt: number;
  painBefore: number;
  painAfter: number;
  redFlag: boolean;
  logs: ExerciseLog[];
  note?: string;
}

export type HelpBranch = "app" | "exercise" | "body";
