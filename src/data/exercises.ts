import type {
  Exercise,
  ExerciseId,
  InjuryCategory,
  Lang,
  MonthlyWeekPlan,
  PlanItem,
} from "../types";

/**
 * The v0.1 library. Ten exercises cover the first six to eight weeks after a
 * hip fracture or hip/knee replacement, which is the hackathon user.
 *
 * Angles are hip/knee/ankle ranges measured from the camera. Defaults follow
 * common post-op protocols and are deliberately conservative: hip flexion is
 * capped at 90 degrees, no midline crossing, no internal rotation.
 *
 * These are DEFAULTS FOR A TEMPLATE. A physiotherapist overrides them per
 * patient in the plan. The app never widens them on its own.
 */
export const EXERCISES: Record<ExerciseId, Exercise> = {
  ankle_pump: {
    id: "ankle_pump",
    name: { ml: "കണങ്കാൽ പമ്പ്", en: "Ankle pump" },
    position: "lying_supine",
    side: "right",
    bodyPart: "ankle",
    angle: {
      measure: "ankle_pump",
      restAngle: 0,
      targetAngle: 15,
      safeLimit: 30,
      holdSeconds: 0,
      tolerance: 3,
    },
    defaultReps: 10,
    sets: 3,
    setup: {
      ml: "ഫോൺ കാലിന്റെ വശത്ത് വെക്കുക. മുട്ട് നിവർന്ന് കിടക്കുക.",
      en: "Place the phone beside your leg. Lie with your knee straight.",
    },
    cues: {
      ml: ["കാൽമുട്ട് മുകളിലേക്ക് വലിക്കുക", "വിടുക", "നല്ലത്"],
      en: ["Pull your toes up", "Release", "Good"],
    },
    safety: {
      ml: "കാൽവിരൽ നീലയാകുകയോ തണുക്കുകയോ ചെയ്താൽ നിർത്തി ഡോക്ടറെ വിളിക്കുക.",
      en: "Stop and call your physio if toes turn blue or cold.",
    },
    description: {
      ml: "കിടന്നുകൊണ്ട് കാൽമുട്ട് മുകളിലേക്ക് വലിച്ച് വിടുന്നു. രക്തചംക്രമണം മെച്ചപ്പെടുത്താൻ.",
      en: "Lying down, pull the toes toward you and release. Improves circulation.",
    },
  },

  quad_set: {
    id: "quad_set",
    name: { ml: "തുട ഇറുക്കൽ", en: "Quad set" },
    position: "lying_supine",
    side: "right",
    bodyPart: "knee",
    angle: {
      measure: "knee_extension_deficit",
      restAngle: 8,
      targetAngle: 0,
      safeLimit: 0,
      holdSeconds: 5,
      tolerance: 2,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "ഫോൺ കാലിന്റെ വശത്ത് വെക്കുക. കാൽ പരന്ന് കിടക്കട്ടെ.",
      en: "Phone beside the leg. Heel flat on the bed.",
    },
    cues: {
      ml: ["തുടയിലെ പേശി ഇറുക്കുക", "അഞ്ച് സെക്കൻഡ് പിടിക്കുക", "വിടുക"],
      en: ["Tighten the thigh muscle", "Hold five seconds", "Release"],
    },
    safety: {
      ml: "മുട്ടിന് മുന്നിൽ കടുത്ത വേദന വന്നാൽ നിർത്തുക.",
      en: "Stop if you feel sharp pain in the front of the knee.",
    },
    description: {
      ml: "കിടന്നുകൊണ്ട് തുടയിലെ പേശി ഇറുക്കി 5 സെക്കൻഡ് പിടിക്കുന്നു.",
      en: "Lying down, tighten the thigh muscle and hold for 5 seconds.",
    },
  },

  isometric_adduction: {
    id: "isometric_adduction",
    name: { ml: "ഇടുപ്പ് ഇറുക്കൽ", en: "Isometric hip adduction" },
    position: "lying_supine",
    side: "right",
    bodyPart: "hip",
    angle: {
      measure: "hip_abduction",
      restAngle: 0,
      targetAngle: 0,
      safeLimit: 5,
      holdSeconds: 5,
      tolerance: 2,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "ഒരു തലയണ കാലുകൾക്കിടയിൽ വെക്കുക. ഫോൺ കാലിന് മുകളിൽ നിന്ന് ഷൂട്ട് ചെയ്യട്ടെ.",
      en: "Put a pillow between the knees. Phone above the legs, looking down.",
    },
    cues: {
      ml: ["തലയണയിലേക്ക് ഇറുക്കുക", "അഞ്ച് സെക്കൻഡ് പിടിക്കുക", "വിടുക"],
      en: ["Press into the pillow", "Hold five seconds", "Release"],
    },
    safety: {
      ml: "ഇടുപ്പിൽ തുളയ്ക്കുന്ന വേദന വന്നാൽ ഉടൻ നിർത്തുക.",
      en: "Stop at once if you feel a sharp pain in the hip.",
    },
    description: {
      ml: "തലയണയിൽ കാലുകൾ കൊണ്ട് ഇറുക്കി പിടിക്കുന്നു.",
      en: "Squeeze a pillow between the legs.",
    },
  },

  heel_slide: {
    id: "heel_slide",
    name: { ml: "കുതികാൽ വലിച്ചിഴയ്ക്കൽ", en: "Heel slide" },
    position: "lying_supine",
    side: "right",
    bodyPart: "knee",
    angle: {
      measure: "knee_flexion",
      restAngle: 5,
      targetAngle: 60,
      safeLimit: 90,
      holdSeconds: 0,
      tolerance: 4,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "ഫോൺ കിടക്കയുടെ വശത്ത്, ഇടുപ്പിന്റെ ഉയരത്തിൽ വെക്കുക. മുട്ട് ഫ്രെയിമിൽ കാണണം.",
      en: "Phone on the bed beside you at hip height. Your knee must be in frame.",
    },
    cues: {
      ml: ["കുതികാൽ ശരീരത്തിലേക്ക് വലിക്കുക", "മുട്ട് വളയ്ക്കുക", "പതിയെ നേരെ ആക്കുക"],
      en: ["Slide your heel toward you", "Bend the knee", "Straighten slowly"],
    },
    safety: {
      ml: "ഇടുപ്പ് 90 ഡിഗ്രിയിൽ കൂടി വളയ്ക്കരുത്.",
      en: "Do not bend the hip past 90 degrees.",
    },
    description: {
      ml: "കിടന്നുകൊണ്ട് കുതികാൽ ശരീരത്തിലേക്ക് വലിച്ചിഴച്ച് മുട്ട് വളയ്ക്കുന്നു.",
      en: "Lying down, slide the heel toward the body, bending the knee.",
    },
  },

  terminal_knee_extension: {
    id: "terminal_knee_extension",
    name: { ml: "മുട്ട് നിവർത്തൽ", en: "Terminal knee extension" },
    position: "lying_supine",
    side: "right",
    bodyPart: "knee",
    angle: {
      measure: "knee_extension_deficit",
      restAngle: 15,
      targetAngle: 0,
      safeLimit: 0,
      holdSeconds: 3,
      tolerance: 3,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "മുട്ടിനടിയിൽ ഒരു തലയണ വെക്കുക. ഫോൺ വശത്ത് വെക്കുക.",
      en: "Rolled towel under the knee. Phone beside the leg.",
    },
    cues: {
      ml: ["കാൽമുട്ട് നേരെ നിവർത്തുക", "മൂന്ന് സെക്കൻഡ് പിടിക്കുക", "വിടുക"],
      en: ["Straighten the knee fully", "Hold three seconds", "Release"],
    },
    safety: {
      ml: "മുട്ട് പൂർത്തിയായി നിവർത്താൻ ബുദ്ധിമുട്ടുണ്ടെങ്കിൽ ബലം പ്രയോഗിക്കരുത്.",
      en: "Do not force full extension if it is painful.",
    },
    description: {
      ml: "മുട്ടിനടിയിലെ തലയണയിൽ ബലം കൊടുത്ത് മുട്ട് നേരെ നിവർത്തുന്നു.",
      en: "Press the knee down into a towel roll to straighten it.",
    },
  },

  seated_knee_extension: {
    id: "seated_knee_extension",
    name: { ml: "ഇരുന്ന് മുട്ട് നിവർത്തൽ", en: "Seated knee extension" },
    position: "seated",
    side: "right",
    bodyPart: "knee",
    angle: {
      measure: "knee_flexion",
      restAngle: 90,
      targetAngle: 5,
      safeLimit: 0,
      holdSeconds: 2,
      tolerance: 5,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "കസേരയിൽ ഇരിക്കുക. ഫോൺ രണ്ട് മീറ്റർ അകലെ, കാലിന്റെ വശത്ത്, തറയിൽ വെക്കുക.",
      en: "Sit on a chair. Phone two metres away, to the side of your leg, on the floor.",
    },
    cues: {
      ml: ["കാൽ മുകളിലേക്ക് ഉയർത്തി നിവർത്തുക", "അൽപ്പം പിടിക്കുക", "പതിയെ താഴ്ത്തുക"],
      en: ["Lift the leg straight", "Hold briefly", "Lower slowly"],
    },
    safety: {
      ml: "തുടയിൽ കടുത്ത വേദന വന്നാൽ നിർത്തുക.",
      en: "Stop if the thigh hurts sharply.",
    },
    description: {
      ml: "കസേരയിൽ ഇരുന്ന് കാൽ നേരെ ഉയർത്തുന്നു.",
      en: "Seated, straighten the leg out in front of you.",
    },
  },

  sit_to_stand: {
    id: "sit_to_stand",
    name: { ml: "എഴുന്നേൽക്കൽ", en: "Sit to stand" },
    position: "seated",
    side: "right",
    bodyPart: "hip",
    angle: {
      measure: "knee_flexion",
      restAngle: 90,
      targetAngle: 10,
      safeLimit: 0,
      holdSeconds: 1,
      tolerance: 6,
    },
    defaultReps: 8,
    sets: 2,
    setup: {
      ml: "കസേര കഠിനമായ ഒരു മേശയ്ക്ക് അരികിൽ. ഫോൺ വശത്ത്, 2 മീറ്റർ അകലെ.",
      en: "Chair against a solid table. Phone two metres to the side.",
    },
    cues: {
      ml: ["കാൽ മുന്നോട്ട് വെക്കുക", "പതിയെ എഴുന്നേൽക്കുക", "പതിയെ ഇരിക്കുക"],
      en: ["Feet slightly forward", "Stand up slowly", "Sit down slowly"],
    },
    safety: {
      ml: "തലകറക്കമോ ബലക്ഷയമോ തോന്നിയാൽ ഉടൻ ഇരിക്കുക.",
      en: "Sit down immediately if you feel dizzy.",
    },
    description: {
      ml: "കസേരയിൽ നിന്ന് എഴുന്നേറ്റ് വീണ്ടും ഇരിക്കുന്നു.",
      en: "Stand up from the chair and sit back down.",
    },
  },

  side_lying_hip_abduction: {
    id: "side_lying_hip_abduction",
    name: { ml: "കിടന്ന് കാൽ വിടർത്തൽ", en: "Side-lying hip abduction" },
    position: "lying_side",
    side: "right",
    bodyPart: "hip",
    angle: {
      measure: "hip_abduction",
      restAngle: 0,
      targetAngle: 25,
      safeLimit: 40,
      holdSeconds: 1,
      tolerance: 3,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "ആരോഗ്യമുള്ള വശം താഴെയാക്കി കിടക്കുക. ഫോൺ രണ്ട് മീറ്റർ അകലെ, ശരീരത്തിന് നേരെ മുന്നിൽ.",
      en: "Lie on your good side. Phone two metres away, facing you.",
    },
    cues: {
      ml: ["മുകളിലെ കാൽ മേലോട്ട് ഉയർത്തുക", "പതിയെ താഴ്ത്തുക", "നല്ലത്"],
      en: ["Lift the top leg up", "Lower slowly", "Good"],
    },
    safety: {
      ml: "ഇടുപ്പിൽ നിന്ന് ഒരു 'ക്ലിക്ക്' അനുഭവപ്പെട്ടാൽ നിർത്തുക.",
      en: "Stop if you feel a click in the hip.",
    },
    description: {
      ml: "വശത്ത് കിടന്ന് മുകളിലെ കാൽ നേരെ മേലോട്ട് ഉയർത്തുന്നു.",
      en: "Side-lying, lift the top leg straight up.",
    },
  },

  standing_hip_abduction: {
    id: "standing_hip_abduction",
    name: { ml: "നിന്ന് കാൽ വിടർത്തൽ", en: "Standing hip abduction" },
    position: "standing",
    side: "right",
    bodyPart: "hip",
    angle: {
      measure: "hip_abduction",
      restAngle: 0,
      targetAngle: 20,
      safeLimit: 35,
      holdSeconds: 1,
      tolerance: 3,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "മേശയുടെ വശത്ത് നിൽക്കുക. ഫോൺ 2 മീറ്റർ അകലെ, നിങ്ങൾക്ക് നേരെ മുന്നിൽ.",
      en: "Stand beside a table. Phone two metres in front of you.",
    },
    cues: {
      ml: ["കാൽ വശത്തേക്ക് ഉയർത്തുക", "പതിയെ താഴ്ത്തുക", "ശരീരം നേരെ നിർത്തുക"],
      en: ["Lift the leg out to the side", "Lower slowly", "Keep your trunk upright"],
    },
    safety: {
      ml: "ഇടുപ്പ് വെളിയിലേക്ക് വളയ്ക്കരുത്. മേശയിൽ കൈ വെക്കുക.",
      en: "Do not twist the hip. Keep a hand on the table.",
    },
    description: {
      ml: "നിന്നുകൊണ്ട് കാൽ വശത്തേക്ക് ഉയർത്തുന്നു.",
      en: "Standing, lift the leg out to the side.",
    },
  },

  heel_raise: {
    id: "heel_raise",
    name: { ml: "കുതികാൽ ഉയർത്തൽ", en: "Heel raise" },
    position: "standing",
    side: "right",
    bodyPart: "ankle",
    angle: {
      measure: "heel_raise",
      restAngle: 0,
      targetAngle: 12,
      safeLimit: 25,
      holdSeconds: 1,
      tolerance: 3,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "മേശയിൽ കൈ വെച്ച് നിൽക്കുക. ഫോൺ 2 മീറ്റർ അകലെ, നേരെ മുന്നിൽ.",
      en: "Stand holding a table. Phone two metres in front.",
    },
    cues: {
      ml: ["കുതികാൽ ഉയർത്തുക", "പതിയെ താഴ്ത്തുക", "നല്ലത്"],
      en: ["Lift your heels", "Lower slowly", "Good"],
    },
    safety: {
      ml: "ബലക്ഷയം തോന്നിയാൽ നിർത്തുക.",
      en: "Stop if you feel unsteady.",
    },
    description: {
      ml: "നിന്നുകൊണ്ട് കുതികാൽ മുകളിലേക്ക് ഉയർത്തുന്നു.",
      en: "Standing, rise onto your toes.",
    },
  },

  elbow_flexion: {
    id: "elbow_flexion",
    name: { ml: "കൈമുട്ട് വളയ്ക്കൽ", en: "Elbow flexion" },
    position: "seated",
    side: "right",
    bodyPart: "elbow",
    angle: {
      measure: "elbow_flexion",
      restAngle: 10,
      targetAngle: 110,
      safeLimit: 135,
      holdSeconds: 1,
      tolerance: 5,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "കസേരയിൽ നിവർന്ന് ഇരിക്കുക. കൈമുട്ട് ശരീരത്തോട് ചേർത്ത്, ഫോൺ വശത്ത് വെക്കുക.",
      en: "Sit upright. Keep your elbow close to your side, phone to your side.",
    },
    cues: {
      ml: ["കൈപ്പത്തി തോളിലേക്ക് വളയ്ക്കുക", "ഒരു സെക്കൻഡ് പിടിക്കുക", "പതിയെ നിവർത്തുക"],
      en: ["Curl your hand toward your shoulder", "Hold one second", "Lower slowly"],
    },
    safety: {
      ml: "കൈമുട്ടിനുള്ളിൽ തുളയ്ക്കുന്ന വേദനയോ തരിപ്പോ വന്നാൽ നിർത്തുക.",
      en: "Stop if you feel sharp joint pain or tingling down the fingers.",
    },
    description: {
      ml: "കൈമുട്ട് പതിയെ വളച്ച് നിവർത്തുന്നു. കൈയുടെ പേശികൾക്ക് ബലം നൽകാൻ.",
      en: "Slowly flex and extend the elbow to rebuild biceps and forearm strength.",
    },
  },

  shoulder_abduction: {
    id: "shoulder_abduction",
    name: { ml: "തോൾ വശത്തേക്ക് ഉയർത്തൽ", en: "Shoulder abduction" },
    position: "seated",
    side: "right",
    bodyPart: "shoulder",
    angle: {
      measure: "shoulder_abduction",
      restAngle: 10,
      targetAngle: 80,
      safeLimit: 105,
      holdSeconds: 1,
      tolerance: 5,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "കസേരയിൽ നേരെ ഇരിക്കുക. ഫോൺ നിങ്ങൾക്ക് നേരെ മുന്നിൽ വെക്കുക.",
      en: "Sit tall facing the phone, with room to lift your arm out to the side.",
    },
    cues: {
      ml: ["കൈ വശത്തേക്ക് തോളിന്റെ ഉയരത്തിൽ ഉയർത്തുക", "തോൾ ചുളിക്കരുത്", "പതിയെ താഴ്ത്തുക"],
      en: ["Lift your arm out to shoulder height", "Keep your shoulder relaxed", "Lower slowly"],
    },
    safety: {
      ml: "തോളിന് മുകളിൽ കുത്തുന്ന വേദന തോന്നിയാൽ 90 ഡിഗ്രിയിൽ നിർത്തുക.",
      en: "Stop below 90° if you feel pinching at the top of the shoulder.",
    },
    description: {
      ml: "കൈ നേരെ വശത്തേക്ക് ഉയർത്തി താഴ്ത്തുന്നു.",
      en: "Lift the arm out to the side to restore deltoid and shoulder mobility.",
    },
  },

  wrist_extension: {
    id: "wrist_extension",
    name: { ml: "കൈത്തണ്ട ഉയർത്തൽ", en: "Forearm & wrist extension" },
    position: "seated",
    side: "right",
    bodyPart: "wrist",
    angle: {
      measure: "wrist_extension",
      restAngle: 0,
      targetAngle: 45,
      safeLimit: 70,
      holdSeconds: 2,
      tolerance: 4,
    },
    defaultReps: 10,
    sets: 2,
    setup: {
      ml: "കൈത്തണ്ട മേശയിൽ വെക്കുക, കൈപ്പത്തി അരികിൽ തൂങ്ങിക്കിടക്കട്ടെ. ഫോൺ വശത്ത് വെക്കുക.",
      en: "Rest your forearm on a table with the wrist at the edge. Phone to the side.",
    },
    cues: {
      ml: ["കൈപ്പത്തി മുകളിലേക്ക് ഉയർത്തുക", "രണ്ട് സെക്കൻഡ് പിടിക്കുക", "പതിയെ താഴ്ത്തുക"],
      en: ["Lift the back of your hand up", "Hold two seconds", "Lower slowly"],
    },
    safety: {
      ml: "കൈമുട്ടിന്റെ പുറത്ത് കടുത്ത വേദന വന്നാൽ നിർത്തുക.",
      en: "Stop if pain spikes sharply on the outside of the elbow.",
    },
    description: {
      ml: "കൈത്തണ്ട മേശയിൽ വെച്ച് കൈപ്പത്തി മുകളിലേക്ക് ഉയർത്തുന്നു.",
      en: "Supported on a table, extend the wrist to strengthen forearm extensors.",
    },
  },
};

/** The three exercises the camera reads reliably in v0.1. */
export const CAMERA_READY: ExerciseId[] = [
  "heel_slide",
  "seated_knee_extension",
  "side_lying_hip_abduction",
  "elbow_flexion",
  "shoulder_abduction",
];

export function isCameraReady(id: ExerciseId): boolean {
  return CAMERA_READY.includes(id);
}

export function exerciseList(): Exercise[] {
  return Object.values(EXERCISES);
}

export function itemToExercise(item: PlanItem, patientSide?: Exercise["side"]): Exercise {
  const base = EXERCISES[item.exerciseId];
  return {
    ...base,
    side: item.side ?? patientSide ?? base.side,
    angle: {
      ...base.angle,
      targetAngle: item.targetAngle ?? base.angle.targetAngle,
      safeLimit: item.safeLimit ?? base.angle.safeLimit,
    },
  };
}

/** A starting plan a physio can edit. Post-hip-fracture, weeks 2 to 4. */
export const TEMPLATE_PLAN: PlanItem[] = [
  { exerciseId: "ankle_pump", reps: 10, sets: 3 },
  { exerciseId: "quad_set", reps: 10, sets: 2 },
  { exerciseId: "heel_slide", reps: 10, sets: 2, targetAngle: 60 },
  { exerciseId: "seated_knee_extension", reps: 10, sets: 2 },
  { exerciseId: "sit_to_stand", reps: 8, sets: 2 },
];

/** Upper-limb rehab starter plan (post-cast / arm fracture / shoulder recovery). */
export const ARM_TEMPLATE_PLAN: PlanItem[] = [
  { exerciseId: "elbow_flexion", reps: 10, sets: 2 },
  { exerciseId: "shoulder_abduction", reps: 10, sets: 2 },
  { exerciseId: "wrist_extension", reps: 10, sets: 2 },
];

export interface InjuryPreset {
  id: InjuryCategory;
  limb: "leg" | "arm";
  label: { ml: string; en: string };
  defaultCondition: string;
}

export const INJURY_PRESETS: InjuryPreset[] = [
  {
    id: "hip_fracture",
    limb: "leg",
    label: { ml: "ഇടുപ്പ് ഒടിവ് / ശസ്ത്രക്രിയ", en: "Hip fracture / post-surgery" },
    defaultCondition: "Hip fracture - post surgery",
  },
  {
    id: "knee_rehab",
    limb: "leg",
    label: { ml: "കാൽമുട്ട് പരിക്ക് / TKR", en: "Knee surgery / ligament rehab" },
    defaultCondition: "Knee post-op / stiffness",
  },
  {
    id: "ankle_fracture",
    limb: "leg",
    label: { ml: "കണങ്കാൽ ഒടിവ് / പ്ലാസ്റ്റർ ശേഷം", en: "Ankle fracture / post-cast" },
    defaultCondition: "Ankle fracture - post cast",
  },
  {
    id: "shoulder_rehab",
    limb: "arm",
    label: { ml: "തോൾ പരിക്ക് / മരവിപ്പ്", en: "Shoulder / clavicle injury" },
    defaultCondition: "Shoulder mobility rehab",
  },
  {
    id: "elbow_rehab",
    limb: "arm",
    label: { ml: "കൈമുട്ട് ഒടിവ് / മുറുകൽ", en: "Elbow fracture / stiffness" },
    defaultCondition: "Elbow stiffness - post cast",
  },
  {
    id: "wrist_colles",
    limb: "arm",
    label: { ml: "കൈത്തണ്ട / Colles ഒടിവ്", en: "Wrist / Colles fracture" },
    defaultCondition: "Distal radius (Colles) post-cast",
  },
];

/**
 * Generates a 4-week progressive monthly rehabilitation plan matched to the
 * patient's injury category. A physiotherapist can review and customize any week.
 */
export function buildMonthlyPlan(
  category: InjuryCategory,
  lang: Lang
): { weeklySchedule: MonthlyWeekPlan[]; milestone: string; items: PlanItem[] } {
  const isArm =
    category === "shoulder_rehab" ||
    category === "elbow_rehab" ||
    category === "wrist_colles";

  const weeklySchedule: MonthlyWeekPlan[] = isArm
    ? [
        {
          week: 1,
          focus: {
            ml: "ആഴ്ച 1: സുരക്ഷിത തുടക്കവും പേശി ഉണർത്തലും",
            en: "Week 1: Gentle activation and swelling control",
          },
          milestone: {
            ml: "വേദനയില്ലാതെ ചെറിയ കോണിൽ കൈ ചലിപ്പിക്കുക",
            en: "Move the joint gently within half range without sharp pain",
          },
          items:
            category === "wrist_colles"
              ? [
                  { exerciseId: "wrist_extension", reps: 8, sets: 2, targetAngle: 25 },
                  { exerciseId: "elbow_flexion", reps: 8, sets: 2, targetAngle: 85 },
                ]
              : category === "shoulder_rehab"
              ? [
                  { exerciseId: "shoulder_abduction", reps: 8, sets: 2, targetAngle: 55 },
                  { exerciseId: "elbow_flexion", reps: 8, sets: 2, targetAngle: 90 },
                ]
              : [
                  { exerciseId: "elbow_flexion", reps: 8, sets: 2, targetAngle: 85 },
                  { exerciseId: "wrist_extension", reps: 8, sets: 2, targetAngle: 30 },
                ],
        },
        {
          week: 2,
          focus: {
            ml: "ആഴ്ച 2: സന്ധി ചലനശേഷി കൂട്ടൽ",
            en: "Week 2: Active range of motion recovery",
          },
          milestone: {
            ml: "ദൈനംദിന പ്രവൃത്തികൾക്ക് കൈ ഉയർത്താൻ കഴിയുക",
            en: "Reach comfortable mid-range flexion and extension smoothly",
          },
          items: [
            { exerciseId: "elbow_flexion", reps: 10, sets: 2, targetAngle: 100 },
            { exerciseId: "shoulder_abduction", reps: 10, sets: 2, targetAngle: 70 },
            { exerciseId: "wrist_extension", reps: 10, sets: 2, targetAngle: 38 },
          ],
        },
        {
          week: 3,
          focus: {
            ml: "ആഴ്ച 3: പേശി ബലവും നിയന്ത്രണവും",
            en: "Week 3: Controlled strength and end-range hold",
          },
          milestone: {
            ml: "ലക്ഷ്യ കോണിൽ 2 സെക്കൻഡ് ഉറപ്പോടെ പിടിക്കുക",
            en: "Hold target angles steadily for full prescribed repetitions",
          },
          items: [
            { exerciseId: "elbow_flexion", reps: 12, sets: 2, targetAngle: 110 },
            { exerciseId: "shoulder_abduction", reps: 12, sets: 2, targetAngle: 80 },
            { exerciseId: "wrist_extension", reps: 12, sets: 2, targetAngle: 45 },
          ],
        },
        {
          week: 4,
          focus: {
            ml: "ആഴ്ച 4: പൂർണ്ണ ദൈനംദിന ചലനം",
            en: "Week 4: Functional upper-limb endurance",
          },
          milestone: {
            ml: "ഭക്ഷണം കഴിക്കാനും വസ്ത്രം ധരിക്കാനും സ്വയം കൈ ഉപയോഗിക്കുക",
            en: "Complete full 3-set upper-limb program for daily tasks",
          },
          items: [
            { exerciseId: "elbow_flexion", reps: 12, sets: 3, targetAngle: 115 },
            { exerciseId: "shoulder_abduction", reps: 12, sets: 3, targetAngle: 85 },
            { exerciseId: "wrist_extension", reps: 12, sets: 3, targetAngle: 48 },
          ],
        },
      ]
    : [
        {
          week: 1,
          focus: {
            ml: "ആഴ്ച 1: രക്തയോട്ടവും മൃദു തുടക്കവും",
            en: "Week 1: Circulation and gentle quad activation",
          },
          milestone: {
            ml: "കാൽമുട്ട് നേരെ ഇറുക്കാനും കണങ്കാൽ പമ്പ് ചെയ്യാനും കഴിയുക",
            en: "Complete gentle isometric holds and ankle pumps pain-free",
          },
          items:
            category === "ankle_fracture"
              ? [
                  { exerciseId: "ankle_pump", reps: 10, sets: 3, targetAngle: 12 },
                  { exerciseId: "quad_set", reps: 8, sets: 2 },
                  { exerciseId: "seated_knee_extension", reps: 8, sets: 2, targetAngle: 15 },
                ]
              : [
                  { exerciseId: "ankle_pump", reps: 10, sets: 3 },
                  { exerciseId: "quad_set", reps: 10, sets: 2 },
                  { exerciseId: "heel_slide", reps: 8, sets: 2, targetAngle: 45 },
                ],
        },
        {
          week: 2,
          focus: {
            ml: "ആഴ്ച 2: സുരക്ഷിത മുട്ട് വളയ്ക്കലും ഇടുപ്പ് നിയന്ത്രണവും",
            en: "Week 2: Active knee flexion and supported hip work",
          },
          milestone: {
            ml: "60° വരെ മുട്ട് വളയ്ക്കാനും കസേരയിൽ കാൽ നിവർത്താനും കഴിയുക",
            en: "Reach 60 deg heel slide and steady seated knee extension",
          },
          items: [
            { exerciseId: "ankle_pump", reps: 10, sets: 3 },
            { exerciseId: "heel_slide", reps: 10, sets: 2, targetAngle: 60 },
            { exerciseId: "seated_knee_extension", reps: 10, sets: 2, targetAngle: 10 },
            { exerciseId: "isometric_adduction", reps: 10, sets: 2 },
          ],
        },
        {
          week: 3,
          focus: {
            ml: "ആഴ്ച 3: ഇടുപ്പ് ബലവും മുട്ട് പൂർണ്ണ നിവർത്തലും",
            en: "Week 3: Hip abductor control and terminal knee lock",
          },
          milestone: {
            ml: "വശത്തേക്ക് കാൽ ഉയർത്താനും ഉറപ്പോടെ നിൽക്കാനും കഴിയുക",
            en: "Perform side-lying hip abduction and terminal knee extension",
          },
          items: [
            { exerciseId: "terminal_knee_extension", reps: 10, sets: 2 },
            { exerciseId: "seated_knee_extension", reps: 12, sets: 2, targetAngle: 5 },
            { exerciseId: "side_lying_hip_abduction", reps: 10, sets: 2, targetAngle: 25 },
            { exerciseId: "heel_raise", reps: 10, sets: 2 },
          ],
        },
        {
          week: 4,
          focus: {
            ml: "ആഴ്ച 4: എഴുന്നേൽക്കലും ദൈനംദിന നടത്തവും",
            en: "Week 4: Functional sit-to-stand and standing balance",
          },
          milestone: {
            ml: "സഹായത്തോടെ കസേരയിൽ നിന്ന് ഉറപ്പോടെ എഴുന്നേൽക്കുക",
            en: "Complete guarded sit-to-stand and standing hip abduction sets",
          },
          items: [
            { exerciseId: "sit_to_stand", reps: 8, sets: 2, targetAngle: 10 },
            { exerciseId: "standing_hip_abduction", reps: 10, sets: 2, targetAngle: 20 },
            { exerciseId: "heel_raise", reps: 12, sets: 2, targetAngle: 15 },
            { exerciseId: "seated_knee_extension", reps: 12, sets: 2, targetAngle: 5 },
          ],
        },
      ];

  const week1 = weeklySchedule[0];
  return {
    weeklySchedule,
    milestone: week1.milestone[lang],
    items: week1.items,
  };
}
