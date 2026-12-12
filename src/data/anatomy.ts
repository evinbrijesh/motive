import type { ExerciseId } from "../types";

export type MuscleId =
  // Lower limb
  | "rectus_femoris"
  | "vastus_lateralis"
  | "vastus_medialis"
  | "hamstrings_lat"
  | "hamstrings_med"
  | "gluteus_medius"
  | "gluteus_maximus"
  | "adductors"
  | "tibialis_anterior"
  | "gastrocnemius"
  | "soleus"
  // Upper limb (arm)
  | "deltoid_lat"
  | "deltoid_ant"
  | "biceps_long"
  | "biceps_short"
  | "brachialis"
  | "triceps_long"
  | "triceps_lat"
  | "brachioradialis"
  | "forearm_flexors"
  | "forearm_extensors";

export type LimbKind = "leg" | "arm";
export type FocusRegion = "hip" | "knee" | "ankle" | "shoulder" | "elbow" | "wrist";
export type RehabMode = "isometric" | "active_mobilisation" | "functional";

/**
 * Ellipsoid highlight mask in ecorche-hd-rigged.glb bind-pose coordinates:
 * +X = anterior (front), +Y = superior (0 floor .. 1 top), +Z = right-lateral.
 */
export interface RedZone {
  center: [number, number, number];
  radius: [number, number, number];
  /** 1.0 = primary working/soreness zone, 0.55 = secondary stabilizer. */
  weight: number;
}

export interface ExerciseAnatomy {
  limb: LimbKind;
  region: FocusRegion;
  rehabMode: RehabMode;
  regionLabel: { ml: string; en: string };
  /** Working muscles highlighted in red as they contract. */
  primary: MuscleId[];
  /** Secondary stabilizers shown in muted crimson. */
  secondary: MuscleId[];
  /** Label for the red working & expected-soreness highlight in the HUD. */
  activeSummary: { ml: string; en: string };
  /** Plain explanation of where the patient should feel work/tension (red zone). */
  painWorkNote: { ml: string; en: string };
  /** Plain explanation of the movement mechanics. */
  actionNote: { ml: string; en: string };
  /** Maheshwari 7th Ed. anatomical & clinical reference data. */
  clinical: {
    bones: { ml: string; en: string };
    jointType: { ml: string; en: string };
    rehabGoal: { ml: string; en: string };
    precaution: { ml: string; en: string };
    source: string;
  };
  /** Bind-pose muscle highlight zones for the monochrome + crimson-red GLB shader. */
  redZones: RedZone[];
  /**
   * Camera framing in character-aligned scene space (after -90° Y rotation so
   * character faces +Z, right side is on viewer's left at -X, +Y is up).
   */
  camera: { azimuth: number; elevation: number; distance: number };
}

export const EXERCISE_ANATOMY: Record<ExerciseId, ExerciseAnatomy> = {
  ankle_pump: {
    limb: "leg",
    region: "ankle",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "കണങ്കാൽ സന്ധി · Ankle Mortise", en: "Ankle joint" },
    primary: ["tibialis_anterior"],
    secondary: ["gastrocnemius", "soleus"],
    activeSummary: { ml: "മുൻകാൽ പേശി · Tibialis anterior", en: "Tibialis anterior & Calf" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (മുൻകാൽ) നേരിയ വലിവും ക്ഷീണവും സാധാരണമാണ്.",
      en: "Mild pull and warm fatigue along the red front-shin muscle is expected.",
    },
    actionNote: {
      ml: "കാൽവിരൽ പതുക്കെ മുകളിലേക്ക് വലിക്കുമ്പോൾ മുൻകാൽ പേശി ചുരുങ്ങുകയും കാൽവണ്ണ നീളുകയും ചെയ്യുന്നു.",
      en: "Tibialis anterior slowly dorsiflexes the talus inside the ankle mortise while the calf stretches.",
    },
    clinical: {
      bones: {
        ml: "ടിബിയ, ഫിബുല (മാലിയോളസ്), ടാലസ്",
        en: "Distal tibia, fibula (malleoli) & talus dome",
      },
      jointType: {
        ml: "മോഡിഫൈഡ് ഹിഞ്ച് സന്ധി (Ankle mortise)",
        en: "Modified hinge mortise joint",
      },
      rehabGoal: {
        ml: "രക്തയോട്ടം കൂട്ടാനും കാൽ മുറുകലും DVT-യും തടയാനും",
        en: "Active calf-shin pumping improves venous return, preventing DVT and ankle stiffness.",
      },
      precaution: {
        ml: "വേദനയില്ലാത്ത പരിധിയിൽ വളരെ പതുക്കെ മാത്രം ചലിപ്പിക്കുക.",
        en: "Move slowly through a pain-free arc; stop if swelling or calf tenderness worsens.",
      },
      source: "Maheshwari 7th Ed., Ch. 7 (p.44) & Ch. 21 (p.159–160)",
    },
    redZones: [
      { center: [0.02, 0.145, 0.055], radius: [0.05, 0.11, 0.05], weight: 1.0 },
      { center: [-0.045, 0.16, 0.04], radius: [0.045, 0.09, 0.045], weight: 0.45 },
    ],
    camera: { azimuth: -0.95, elevation: 0.24, distance: 0.72 },
  },

  quad_set: {
    limb: "leg",
    region: "knee",
    rehabMode: "isometric",
    regionLabel: { ml: "മുട്ടും തുടയും · Knee Extensor", en: "Knee & Quadriceps" },
    primary: ["rectus_femoris", "vastus_lateralis", "vastus_medialis"],
    secondary: [],
    activeSummary: { ml: "തുടയുടെ മുൻപേശി · Quadriceps (Static)", en: "Quadriceps (Static / Isometric)" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (തുടയുടെ മുൻവശം) ഇറുക്കവും നേരിയ ചൂടും സാധാരണമാണ്.",
      en: "Firm tightening and warm ache across the red anterior thigh is expected.",
    },
    actionNote: {
      ml: "കാൽ അനക്കാതെ തുടപേശി ഇറുക്കുമ്പോൾ മുട്ടുചിരട്ട മുകളിലേക്ക് വലിക്കപ്പെട്ട് പേശി ശോഷണം തടയുന്നു.",
      en: "Static isometric contraction thickens the quadriceps and pulls the patella taut without stressing the fracture.",
    },
    clinical: {
      bones: {
        ml: "ഫീമർ, പറ്റെല്ല (മുട്ടുചിരട്ട), ടിബിയൽ ട്യൂബറോസിറ്റി",
        en: "Femur, patella & tibial tuberosity",
      },
      jointType: {
        ml: "മുട്ട് എക്സ്റ്റൻസർ സംവിധാനം (Patello-femoral)",
        en: "Extensor apparatus of the knee (static hold)",
      },
      rehabGoal: {
        ml: "വിശ്രമകാലത്ത് പേശി ശോഷണവും എക്സ്റ്റൻസർ ലാഗും തടയാൻ",
        en: "Prevents quadriceps wasting and extensor lag during early post-fracture healing.",
      },
      precaution: {
        ml: "ശ്വാസം പിടിച്ചുവയ്ക്കരുത്; മുട്ട് കുത്താതെ പതുക്കെ അമർത്തി 5 സെക്കൻഡ് പിടിക്കുക.",
        en: "Breathe steadily during the 5 s isometric hold; avoid jerky downward snapping.",
      },
      source: "Maheshwari 7th Ed., Ch. 12 (p.81) & Ch. 20 (p.145–147)",
    },
    redZones: [
      { center: [0.055, 0.405, 0.052], radius: [0.06, 0.125, 0.06], weight: 1.0 },
      { center: [0.045, 0.305, 0.044], radius: [0.048, 0.055, 0.048], weight: 0.75 },
    ],
    camera: { azimuth: -0.78, elevation: 0.32, distance: 0.92 },
  },

  isometric_adduction: {
    limb: "leg",
    region: "hip",
    rehabMode: "isometric",
    regionLabel: { ml: "ഇടുപ്പും ഉൾതുടയും · Inner Hip", en: "Hip & Inner Thigh" },
    primary: ["adductors"],
    secondary: ["vastus_medialis"],
    activeSummary: { ml: "തുടയുടെ ഉൾപേശി · Hip Adductors", en: "Hip Adductors (Static)" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (ഉൾതുട) നേരിയ വലിച്ചിലും ബലവും തോന്നണം.",
      en: "Steady squeeze and mild warmth in the red inner-thigh zone is expected.",
    },
    actionNote: {
      ml: "തലയണയിലേക്ക് പതുക്കെ അമർത്തുമ്പോൾ ഉൾതുടയിലെ പേശികൾ ഇറുങ്ങി ഇടുപ്പിന് സ്ഥിരത നൽകുന്നു.",
      en: "Adductors contract isometrically inward against the pillow to stabilize the hip socket.",
    },
    clinical: {
      bones: {
        ml: "പെൽവിസ് (പ്യൂബിസ്), ഫീമർ ഷാഫ്റ്റ്",
        en: "Pubic ramus, acetabulum & medial femur",
      },
      jointType: {
        ml: "ബോൾ ആൻഡ് സോക്കറ്റ് സന്ധി (Static hold)",
        en: "Hip ball-and-socket (static adduction)",
      },
      rehabGoal: {
        ml: "ഇടുപ്പ് ഒടിവിന് ശേഷം പെൽവിസ് സ്ഥിരതയും പേശി ബലവും നിലനിർത്താൻ",
        en: "Builds medial hip stability safely without crossing the midline.",
      },
      precaution: {
        ml: "കാൽ മറുകാലിന് കുറുകെ കടക്കരുത്; തലയണയിൽ മാത്രം അമർത്തുക.",
        en: "Never cross the operated leg past the midline; press gently into the pillow only.",
      },
      source: "Maheshwari 7th Ed., Ch. 12 (p.81) & Ch. 18 (p.129)",
    },
    redZones: [
      { center: [0.020, 0.415, 0.022], radius: [0.062, 0.115, 0.042], weight: 1.0 },
      { center: [0.020, 0.415, -0.042], radius: [0.062, 0.115, 0.042], weight: 0.92 },
    ],
    camera: { azimuth: -0.38, elevation: 0.48, distance: 0.94 },
  },

  heel_slide: {
    limb: "leg",
    region: "knee",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "മുട്ടും ഇടുപ്പും · Knee & Hip", en: "Knee & Hip Flexion" },
    primary: ["hamstrings_lat", "hamstrings_med"],
    secondary: ["rectus_femoris"],
    activeSummary: { ml: "തുടയുടെ പിൻപേശി · Hamstrings", en: "Hamstrings & Knee Flexors" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (പിൻതുട) നേരിയ വലിവും ക്ഷീണവും സാധാരണമാണ്.",
      en: "Gentle pull and effort along the red posterior thigh is expected work.",
    },
    actionNote: {
      ml: "കുതികാൽ കിടക്കയിലൂടെ പതുക്കെ വലിക്കുമ്പോൾ പിൻതുട ചുരുങ്ങി മുട്ടും ഇടുപ്പും സുരക്ഷിതമായി വളയുന്നു.",
      en: "Hamstrings slowly flex the tibio-femoral hinge while the heel stays supported on the bed.",
    },
    clinical: {
      bones: {
        ml: "ഫീമർ കോണ്ടൈൽ, ടിബിയ, പറ്റെല്ല",
        en: "Femoral condyles, tibial plateau & patella",
      },
      jointType: {
        ml: "ഹിഞ്ച് സന്ധി (Tibio-femoral active flexion)",
        en: "Tibio-femoral hinge joint",
      },
      rehabGoal: {
        ml: "ക്വാഡ്രിസെപ്സ് ഒട്ടിപ്പിടിക്കലും മുട്ട് മുറുകലും (Knee stiffness) തടയാൻ",
        en: "Prevents intra-articular adhesions and quadriceps tether stiffness after femur/knee trauma.",
      },
      precaution: {
        ml: "കുതികാൽ കിടക്കയിൽ തൊട്ടുതന്നെ വളരെ പതുക്കെ വലിക്കുക; ബലമായി മടക്കരുത്.",
        en: "Slide slowly with heel supported; never force past sharp pain or hip flexion limits.",
      },
      source: "Maheshwari 7th Ed., Ch. 7 (p.51) & Ch. 20 (p.145–147)",
    },
    redZones: [
      { center: [-0.032, 0.405, 0.048], radius: [0.055, 0.125, 0.055], weight: 1.0 },
      { center: [0.050, 0.390, 0.050], radius: [0.048, 0.10, 0.048], weight: 0.45 },
    ],
    camera: { azimuth: -1.12, elevation: 0.26, distance: 1.02 },
  },

  terminal_knee_extension: {
    limb: "leg",
    region: "knee",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "മുട്ട് സന്ധി · Terminal Extension", en: "Knee Joint (VMO)" },
    primary: ["vastus_medialis", "rectus_femoris", "vastus_lateralis"],
    secondary: [],
    activeSummary: { ml: "മുട്ടിന് മുകളിലെ പേശി · Quadriceps (VMO)", en: "Quadriceps (VMO & Extensor Apparatus)" },
    painWorkNote: {
      ml: "മുട്ടിന് മുകളിലെ ചുവപ്പ് പേശിയിൽ ഇറുക്കവും ചൂടും തോന്നണം.",
      en: "Warm tension in the red muscle just above the kneecap is expected work.",
    },
    actionNote: {
      ml: "മുട്ടിന് മുകളിലെ പേശി ചുരുങ്ങി അവസാന 15° വരെ കാൽ പൂർണമായി നിവർത്തുന്നു.",
      en: "Vastus medialis pulls through the patellar tendon to clear the final 15° of extensor lag.",
    },
    clinical: {
      bones: {
        ml: "ഫീമർ, പറ്റെല്ല, ടിബിയൽ ട്യൂബറോസിറ്റി",
        en: "Distal femur, patella & tibial tuberosity",
      },
      jointType: {
        ml: "മുട്ട് എക്സ്റ്റൻസർ സംവിധാനം",
        en: "Knee extensor apparatus (final 15° arc)",
      },
      rehabGoal: {
        ml: "എക്സ്റ്റൻസർ ലാഗ് (Extensor lag) മാറ്റി നടക്കുമ്പോൾ മുട്ട് ഉറപ്പിക്കാൻ",
        en: "Eliminates extensor lag so the knee locks cleanly during stance phase walking.",
      },
      precaution: {
        ml: "കുതികാൽ പതുക്കെ ഉയർത്തി 3 സെക്കൻഡ് നിർത്തുക; കുത്തനെ താഴ്ത്തരുത്.",
        en: "Lift the heel smoothly, pause 3 s at full straightness, and lower slowly.",
      },
      source: "Maheshwari 7th Ed., Ch. 20 (p.145–147, Fig. 20.1)",
    },
    redZones: [
      { center: [0.052, 0.335, 0.048], radius: [0.052, 0.085, 0.052], weight: 1.0 },
      { center: [0.055, 0.425, 0.052], radius: [0.055, 0.095, 0.055], weight: 0.72 },
    ],
    camera: { azimuth: -0.88, elevation: 0.28, distance: 0.92 },
  },

  seated_knee_extension: {
    limb: "leg",
    region: "knee",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "മുട്ടും തുടയും · Knee & Quadriceps", en: "Knee & Thigh" },
    primary: ["rectus_femoris", "vastus_lateralis", "vastus_medialis"],
    secondary: ["tibialis_anterior"],
    activeSummary: { ml: "തുടയുടെ മുൻപേശി · Quadriceps femoris", en: "Quadriceps Femoris" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (തുടയുടെ മുൻപേശി) ബലവും നേരിയ എരിച്ചിലും സാധാരണമാണ്.",
      en: "Warm muscle effort across the red front thigh is expected work.",
    },
    actionNote: {
      ml: "തുടയുടെ മുൻപേശി പതുക്കെ ചുരുങ്ങി മുട്ടുചിരട്ട വഴി താഴ്കാലിനെ നേരെ ഉയർത്തുന്നു.",
      en: "Quadriceps contract across the patella and patellar tendon to straighten the shin slowly.",
    },
    clinical: {
      bones: {
        ml: "ഫീമർ, പറ്റെല്ല, ടിബിയ",
        en: "Femur, patella & proximal tibia",
      },
      jointType: {
        ml: "ഹിഞ്ച് സന്ധി (Active dynamic extension)",
        en: "Tibio-femoral & patello-femoral joint",
      },
      rehabGoal: {
        ml: "ക്വാഡ്രിസെപ്സ് ശക്തി തിരിച്ചുപിടിക്കാനും മുട്ട് പൂർണമായി നിവർത്താനും",
        en: "Restores dynamic quadriceps strength and full active knee extension after immobilisation.",
      },
      precaution: {
        ml: "3 സെക്കൻഡ് എടുത്ത് ഉയർത്തുക, 3 സെക്കൻഡ് പിടിക്കുക, 3 സെക്കൻഡ് എടുത്ത് താഴ്ത്തുക.",
        en: "Use slow controlled 3 s lift, 3 s hold, 3 s lower; avoid swinging the shin.",
      },
      source: "Maheshwari 7th Ed., Ch. 12 (p.81) & Ch. 20 (p.145–147)",
    },
    redZones: [
      { center: [0.055, 0.405, 0.052], radius: [0.06, 0.13, 0.058], weight: 1.0 },
      { center: [0.026, 0.165, 0.042], radius: [0.042, 0.085, 0.042], weight: 0.4 },
    ],
    camera: { azimuth: -1.02, elevation: 0.20, distance: 0.98 },
  },

  sit_to_stand: {
    limb: "leg",
    region: "hip",
    rehabMode: "functional",
    regionLabel: { ml: "ഇടുപ്പും മുട്ടും · Functional Stand", en: "Hip & Knee" },
    primary: ["gluteus_maximus", "rectus_femoris", "vastus_lateralis"],
    secondary: ["hamstrings_lat", "gastrocnemius"],
    activeSummary: { ml: "ഇടുപ്പും തുടയും · Glutes & Quadriceps", en: "Gluteus Maximus & Quadriceps" },
    painWorkNote: {
      ml: "ഇടുപ്പിലും തുടയുടെ മുൻവശത്തും (ചുവപ്പ്) പേശി ബലം തോന്നണം.",
      en: "Expected effort and mild soreness sit in the red glute and anterior thigh muscles.",
    },
    actionNote: {
      ml: "എഴുന്നേൽക്കുമ്പോൾ ഇടുപ്പ് പേശിയും തുടപേശിയും ഒരുമിച്ച് പ്രവർത്തിച്ച് ശരീരഭാരം ഉയർത്തുന്നു.",
      en: "Gluteus maximus extends the hip while quadriceps extend the knee for independent ADL transfer.",
    },
    clinical: {
      bones: {
        ml: "പെൽവിസ്, ഫീമർ കഴുത്ത് & ട്രോക്കാന്റർ, ടിബിയ",
        en: "Pelvis, proximal femur (trochanter) & tibia",
      },
      jointType: {
        ml: "ഇടുപ്പ് + മുട്ട് സംയുക്ത ഭാരം വഹിക്കൽ",
        en: "Closed-chain hip & knee weight bearing",
      },
      rehabGoal: {
        ml: "ദൈനംദിന ജീവിതത്തിൽ (ADL) പരസഹായമില്ലാതെ എഴുന്നേൽക്കാനും നടക്കാനും",
        en: "Gradual guarded weight bearing restores independent chair transfers (ADL goal).",
      },
      precaution: {
        ml: "കസേരയുടെ കൈപ്പിടിയിൽ പിടിച്ച് പതുക്കെ എഴുന്നേൽക്കുക; തലകറക്കമുണ്ടെങ്കിൽ ഉടൻ ഇരിക്കുക.",
        en: "Use sturdy armrests, rise slowly without locking knees violently, sit if dizzy.",
      },
      source: "Maheshwari 7th Ed., Ch. 12 (p.81–82) & Ch. 18 (p.132)",
    },
    redZones: [
      { center: [0.050, 0.405, 0.050], radius: [0.052, 0.12, 0.052], weight: 1.0 },
      { center: [-0.048, 0.515, 0.050], radius: [0.050, 0.072, 0.052], weight: 0.92 },
    ],
    camera: { azimuth: -1.05, elevation: 0.18, distance: 1.28 },
  },

  side_lying_hip_abduction: {
    limb: "leg",
    region: "hip",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "ഇടുപ്പ് സന്ധി · Hip Abductor Lever", en: "Hip Joint (Abductor)" },
    primary: ["gluteus_medius"],
    secondary: ["gluteus_maximus", "vastus_lateralis"],
    activeSummary: { ml: "ഇടുപ്പ് വശത്തെ പേശി · Gluteus medius", en: "Gluteus Medius & Minimus" },
    painWorkNote: {
      ml: "ഇടുപ്പിന്റെ പുറംവശത്തെ ചുവപ്പ് ഭാഗത്ത് ക്ഷീണവും നേരിയ വേദനയും സാധാരണമാണ്, പക്ഷേ കടുത്ത ഞരമ്പുവേദന ഉണ്ടാകരുത്.",
      en: "Deep fatigue in the red outer-hip abductor is expected, never sharp groin pain.",
    },
    actionNote: {
      ml: "ഇടുപ്പ് വശത്തെ ഗ്ലൂട്ടിയസ് മീഡിയസ് ചുരുങ്ങി ഗ്രേറ്റർ ട്രോക്കാന്റർ വഴി തുടയെ പതുക്കെ ഉയർത്തുന്നു.",
      en: "Gluteus medius pulls on the greater trochanter to lift the femur smoothly in the coronal plane.",
    },
    clinical: {
      bones: {
        ml: "അസെറ്റാബുലം, ഫീമർ കഴുത്ത് (125°), ഗ്രേറ്റർ ട്രോക്കാന്റർ",
        en: "Acetabulum, femoral neck (125°) & greater trochanter",
      },
      jointType: {
        ml: "ഹിപ്പ് അബ്ഡക്ടർ ലിവർ (Abductor lever arm)",
        en: "Hip abductor lever arm (Maheshwari Fig. 18.3)",
      },
      rehabGoal: {
        ml: "നടക്കുമ്പോൾ ഇടുപ്പ് ചരിയുന്നത് (Trendelenburg gait) തടയാൻ",
        en: "Strengthens hip abductors to keep the pelvis level during walking and prevent Trendelenburg limp.",
      },
      precaution: {
        ml: "ഇടുപ്പിൽ തിരുമ്മരുത് (Myositis ossificans അപകടം); 30° പരിധി കടക്കരുത്.",
        en: "Never massage a fractured hip (myositis ossificans risk); stay within your therapist's safe angle.",
      },
      source: "Maheshwari 7th Ed., Ch. 7 (p.52) & Ch. 18 (p.129–134, Fig. 18.3)",
    },
    redZones: [
      { center: [-0.004, 0.535, 0.082], radius: [0.055, 0.070, 0.045], weight: 1.0 },
      { center: [0.015, 0.435, 0.084], radius: [0.048, 0.080, 0.042], weight: 0.55 },
    ],
    camera: { azimuth: -0.40, elevation: 0.32, distance: 1.08 },
  },

  standing_hip_abduction: {
    limb: "leg",
    region: "hip",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "ഇടുപ്പ് സന്ധി · Standing Abduction", en: "Hip Joint" },
    primary: ["gluteus_medius"],
    secondary: ["gluteus_maximus"],
    activeSummary: { ml: "ഇടുപ്പ് വശത്തെ പേശി · Gluteus medius", en: "Gluteus Medius" },
    painWorkNote: {
      ml: "ഇടുപ്പിന്റെ വശത്തെ ചുവപ്പ് പേശിയിൽ ബലവും നേരിയ ക്ഷീണവും സാധാരണമാണ്.",
      en: "Expected work and mild soreness sit in the red lateral hip muscle.",
    },
    actionNote: {
      ml: "താങ്ങിൽ പിടിച്ച് നിൽക്കുമ്പോൾ ഗ്ലൂട്ടിയസ് മീഡിയസ് ചുരുങ്ങി കാൽ പതുക്കെ വശത്തേക്ക് ഉയർത്തുന്നു.",
      en: "Gluteus medius abducts the femur outward while the stance hip stabilizes the pelvis.",
    },
    clinical: {
      bones: {
        ml: "ഇലിയം, ഫീമർ കഴുത്ത്, ഗ്രേറ്റർ ട്രോക്കാന്റർ",
        en: "Ilium, femoral neck & greater trochanter",
      },
      jointType: {
        ml: "ബോൾ ആൻഡ് സോക്കറ്റ് സന്ധി (Abductor lever)",
        en: "Hip abductor mechanism in standing",
      },
      rehabGoal: {
        ml: "നടക്കുമ്പോൾ ബാലൻസും ഇടുപ്പ് ഉറപ്പും (Single-leg stance) മെച്ചപ്പെടുത്താൻ",
        en: "Re-educates pelvic stability for safe single-leg stance during walking.",
      },
      precaution: {
        ml: "കസേരയിലോ മതിലിലോ ഉറപ്പായി പിടിക്കുക; ശരീരം എതിർവശത്തേക്ക് ചരിക്കരുത്.",
        en: "Hold a stable support; keep your trunk upright without leaning sideways.",
      },
      source: "Maheshwari 7th Ed., Ch. 18 (p.129–134)",
    },
    redZones: [
      { center: [-0.004, 0.535, 0.082], radius: [0.055, 0.070, 0.045], weight: 1.0 },
      { center: [-0.045, 0.515, 0.052], radius: [0.048, 0.065, 0.045], weight: 0.55 },
    ],
    camera: { azimuth: -0.35, elevation: 0.14, distance: 1.08 },
  },

  heel_raise: {
    limb: "leg",
    region: "ankle",
    rehabMode: "functional",
    regionLabel: { ml: "കാൽവണ്ണയും കണങ്കാലും · Calf & Ankle", en: "Calf & Ankle" },
    primary: ["gastrocnemius", "soleus"],
    secondary: ["tibialis_anterior"],
    activeSummary: { ml: "കാൽവണ്ണ പേശി · Gastrocnemius & Soleus", en: "Gastrocnemius & Soleus" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (കാൽവണ്ണ) വലിവും ചൂടും സാധാരണമാണ്.",
      en: "Warm tension and muscle burn in the red posterior calf is expected work.",
    },
    actionNote: {
      ml: "കാൽവണ്ണ പേശികൾ ചുരുങ്ങി അക്കിലീസ് ടെൻഡൻ വഴി കുതികാൽ പതുക്കെ ഉയർത്തുന്നു.",
      en: "Gastrocnemius and soleus contract through the Achilles tendon to plantarflex the ankle.",
    },
    clinical: {
      bones: {
        ml: "ടിബിയ, ഫിബുല, ടാലസ്, കാൽക്കേനിയസ് (കുതികാൽ)",
        en: "Tibia, fibula, talus & calcaneus",
      },
      jointType: {
        ml: "കണങ്കാൽ ഹിഞ്ച് സന്ധി (Plantarflexion)",
        en: "Ankle mortise plantarflexion",
      },
      rehabGoal: {
        ml: "നടപ്പിന്റെ തള്ളൽ ശക്തിയും (Push-off) കണങ്കാൽ ഉറപ്പും തിരിച്ചുപിടിക്കാൻ",
        en: "Restores push-off power and calf venous pump strength after lower-limb immobilisation.",
      },
      precaution: {
        ml: "രണ്ടു കൈകളും കസേരയിൽ പിടിക്കുക; കുതികാൽ പതുക്കെ താഴ്ത്തുക.",
        en: "Hold a chair with both hands; lower the heels slowly with control.",
      },
      source: "Maheshwari 7th Ed., Ch. 21 (p.159–160)",
    },
    redZones: [
      { center: [-0.038, 0.180, 0.042], radius: [0.052, 0.115, 0.050], weight: 1.0 },
      { center: [-0.032, 0.072, 0.038], radius: [0.035, 0.055, 0.035], weight: 0.65 },
    ],
    camera: { azimuth: -2.35, elevation: 0.14, distance: 0.92 },
  },

  elbow_flexion: {
    limb: "arm",
    region: "elbow",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "കൈമുട്ടും മുകൾകൈയും · Elbow Hinge", en: "Elbow & Biceps" },
    primary: ["biceps_long", "biceps_short", "brachialis"],
    secondary: ["brachioradialis", "forearm_flexors"],
    activeSummary: { ml: "ബൈസെപ്സ് & ബ്രാക്കിയാലിസ് · Elbow Flexors", en: "Biceps Brachii & Brachialis" },
    painWorkNote: {
      ml: "ചുവപ്പ് ഭാഗത്ത് (മുകൾകൈയുടെ മുൻവശം, കൈമുട്ടിന് മുകളിൽ) നേരിയ വേദനയും വലിവും സാധാരണമാണ്.",
      en: "Expected tension and mild soreness sit in the red anterior upper arm & elbow crease.",
    },
    actionNote: {
      ml: "ബൈസെപ്സും ബ്രാക്കിയാലിസും പതുക്കെ ചുരുങ്ങി കൈത്തണ്ടയെ ഹിഞ്ച് സന്ധിയിലൂടെ തോളിലേക്ക് മടക്കുന്നു.",
      en: "Biceps and brachialis smoothly flex the humero-ulnar hinge without jerking the joint.",
    },
    clinical: {
      bones: {
        ml: "ഹ്യൂമറസ് (ട്രോക്ലിയ & എപ്പികോണ്ടൈൽ), അൾന (ഒലിക്രനോൺ), റേഡിയസ്",
        en: "Distal humerus (trochlea & epicondyles), ulna (olecranon) & radial head",
      },
      jointType: {
        ml: "ഹിഞ്ച് സന്ധി (Humero-ulnar & humero-radial)",
        en: "True hinge joint (carrying angle 11°–14°)",
      },
      rehabGoal: {
        ml: "കൈമുട്ട് മുറുകൽ (Elbow stiffness) മാറ്റി ഭക്ഷണം കഴിക്കാനും മുഖം തൊടാനും കഴിയുന്ന റേഞ്ച് നേടാൻ",
        en: "Restores functional elbow flexion while preventing post-traumatic elbow stiffness.",
      },
      precaution: {
        ml: "മുന്നറിയിപ്പ്: കൈമുട്ടിൽ ഒരിക്കലും തിരുമ്മുകയോ ബലമായി വലിക്കുകയോ ചെയ്യരുത്, മയോസൈറ്റിസ് ഓസിഫിക്കൻസ് (Myositis ossificans) ഉണ്ടാകാം.",
        en: "CRITICAL (Maheshwari Ch.7 & Ch.14): Never massage or passively force a stiff elbow due to high risk of myositis ossificans.",
      },
      source: "Maheshwari 7th Ed., Ch. 7 (p.52) & Ch. 14 (p.96–105)",
    },
    redZones: [
      { center: [0.004, 0.768, 0.168], radius: [0.045, 0.048, 0.078], weight: 1.0 },
      { center: [-0.008, 0.756, 0.265], radius: [0.038, 0.038, 0.055], weight: 0.58 },
    ],
    camera: { azimuth: -0.78, elevation: 0.16, distance: 0.88 },
  },

  shoulder_abduction: {
    limb: "arm",
    region: "shoulder",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "തോൾ സന്ധി · Glenohumeral & Deltoid", en: "Shoulder & Deltoid" },
    primary: ["deltoid_lat", "deltoid_ant"],
    secondary: ["biceps_long"],
    activeSummary: { ml: "ഡെൽറ്റോയിഡ് & റൊട്ടേറ്റർ കഫ് · Deltoid", en: "Deltoid & Rotator Cuff" },
    painWorkNote: {
      ml: "തോളിന്റെ പുറംഭാഗത്തെ ചുവപ്പ് പേശിയിൽ ക്ഷീണവും നേരിയ വേദനയും സാധാരണമാണ്, കുത്തുന്ന വേദന വന്നാൽ നിർത്തുക.",
      en: "Warm fatigue over the red outer-shoulder deltoid cap is expected; stop on sharp pinching.",
    },
    actionNote: {
      ml: "റൊട്ടേറ്റർ കഫ് തോൾസന്ധിയെ ഉറപ്പിക്കുമ്പോൾ ഡെൽറ്റോയിഡ് പേശി ഹ്യൂമറസിനെ പതുക്കെ ഉയർത്തുന്നു.",
      en: "Rotator cuff dynamically stabilizes the humeral head while the deltoid abducts via the deltoid tuberosity.",
    },
    clinical: {
      bones: {
        ml: "ക്ലാവിക്കിൾ, സ്കാപ്പുല (അക്രോമിയോൺ & ഗ്ലെനോയിഡ്), ഹ്യൂമറസ് സർജിക്കൽ നെക്ക്",
        en: "Clavicle, scapula (glenoid & acromion) & proximal humerus (deltoid tuberosity)",
      },
      jointType: {
        ml: "ഗ്ലെനോഹ്യൂമറൽ ബോൾ ആൻഡ് സോക്കറ്റ് സന്ധി",
        en: "Glenohumeral joint + rotator cuff stabilisers",
      },
      rehabGoal: {
        ml: "തോൾ മരവിപ്പും മുറുകലും (Shoulder stiffness / Periarthritis) തടയാൻ",
        en: "Early gentle active abduction prevents frozen shoulder stiffness after clavicle or surgical-neck fracture.",
      },
      precaution: {
        ml: "തോൾ ചെവിയിലേക്ക് ഉയർത്താതെ, 90° പരിധിക്കുള്ളിൽ വളരെ പതുക്കെ മാത്രം ഉയർത്തുക.",
        en: "Keep shoulder relaxed (no shrugging) and stay below the therapist's safe arc to avoid impingement.",
      },
      source: "Maheshwari 7th Ed., Ch. 13 (p.87–93)",
    },
    redZones: [
      { center: [-0.012, 0.788, 0.118], radius: [0.056, 0.058, 0.068], weight: 1.0 },
      { center: [-0.040, 0.782, 0.078], radius: [0.048, 0.048, 0.045], weight: 0.58 },
    ],
    camera: { azimuth: -0.35, elevation: 0.16, distance: 0.92 },
  },

  wrist_extension: {
    limb: "arm",
    region: "wrist",
    rehabMode: "active_mobilisation",
    regionLabel: { ml: "കൈത്തണ്ടയും മണിബന്ധവും · Colles' Wrist", en: "Forearm & Wrist" },
    primary: ["forearm_extensors", "brachioradialis"],
    secondary: ["forearm_flexors"],
    activeSummary: { ml: "കൈത്തണ്ടയുടെ പുറംപേശി · Forearm Extensors", en: "Forearm Extensors" },
    painWorkNote: {
      ml: "കൈത്തണ്ടയുടെ മുകൾഭാഗത്തെ ചുവപ്പ് പേശികളിൽ വലിവും നേരിയ വേദനയും സാധാരണമാണ്.",
      en: "Expected soreness and gentle stretch run along the red dorsal forearm extensors.",
    },
    actionNote: {
      ml: "കൈത്തണ്ടയിലെ പുറംപേശികൾ പതുക്കെ ചുരുങ്ങി കൈപ്പത്തിയെ മുകളിലേക്ക് ഉയർത്തുന്നു.",
      en: "Dorsal forearm extensor bundles pull across the radio-carpal joint to lift the hand slowly.",
    },
    clinical: {
      bones: {
        ml: "റേഡിയസ് (Colles' ഒടിവ് ഭാഗം), അൾന, കാർപൽ എല്ലുകൾ",
        en: "Distal radius (Colles' fracture site), ulna & carpal bones",
      },
      jointType: {
        ml: "റേഡിയോ-കാർപൽ & റേഡിയോ-അൾനാർ സന്ധി",
        en: "Radio-carpal & distal radio-ulnar joint",
      },
      rehabGoal: {
        ml: "പ്ലാസ്റ്റർ മാറ്റിയ ശേഷമുള്ള മണിബന്ധ മുറുകലും വിരൽ മരവിപ്പും മാറ്റാൻ",
        en: "Restores active wrist extension and grip power after 6 weeks of cast immobilisation (Colles' fracture).",
      },
      precaution: {
        ml: "കൈത്തണ്ട മേശയിൽ ഉറപ്പിച്ച് മണിബന്ധം മാത്രം പതുക്കെ ചലിപ്പിക്കുക; വേദനയുള്ളപ്പോൾ വലിക്കരുത്.",
        en: "Rest the forearm flat on a table and move only the wrist smoothly without forcing.",
      },
      source: "Maheshwari 7th Ed., Ch. 15 (p.108–114)",
    },
    redZones: [
      { center: [-0.042, 0.755, 0.298], radius: [0.038, 0.032, 0.078], weight: 1.0 },
      { center: [-0.038, 0.755, 0.382], radius: [0.034, 0.028, 0.044], weight: 0.70 },
    ],
    camera: { azimuth: -0.92, elevation: 0.24, distance: 0.68 },
  },
};
