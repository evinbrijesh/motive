import { INJURY_PRESETS } from "../data/exercises";
import type { InjuryCategory, RehabPhase, Side } from "../types";

export interface ParsedMedicalRecord {
  name?: string;
  age?: number;
  affectedSide?: Side;
  injuryCategory?: InjuryCategory;
  condition?: string;
  surgeryDate?: string;
  phase?: RehabPhase;
  phaseReason?: { ml: string; en: string };
  therapistName?: string;
  therapistEmail?: string;
  therapistPhone?: string;
  matchedFields: string[];
  rawText: string;
}

export interface ExtractedFileResult {
  text: string;
  dataUrl?: string;
  kind: "pdf" | "image" | "text" | "json";
}

export const SAMPLE_MEDICAL_RECORDS: {
  id: string;
  label: { ml: string; en: string };
  text: string;
}[] = [
  {
    id: "hip_immobilized",
    label: {
      ml: "ഉദാഹരണം 1: ഇടുപ്പ് ശസ്ത്രക്രിയ (ഇമ്മൊബിലൈസേഷൻ ലോക്ക്)",
      en: "Sample 1: Post-op Hip ORIF (Immobilization hold)",
    },
    text: `KOCHI ORTHOPAEDIC HOSPITAL - DISCHARGE SUMMARY
Patient Name: Lakshmi Kutty
Age: 71 Years / F
Diagnosis: Left Intertrochanteric Fracture Hip (ORIF with DHS)
Surgery Date: 2026-12-08
Plan & Advice: Keep in derotation boot / strict bed rest and non-weight bearing immobilization for 2 weeks until suture review. Do not start active hip exercises yet.
Physiotherapist: Dr. Arun Varghese
Email: dr.arun.physio@gmail.com
Phone: +91 9847011223`,
  },
  {
    id: "wrist_mobilized",
    label: {
      ml: "ഉദാഹരണം 2: കൈത്തണ്ട പ്ലാസ്റ്റർ മാറ്റി (മൊബിലൈസേഷൻ)",
      en: "Sample 2: Colles Wrist Cast Removed (Mobilization)",
    },
    text: `MEDICAL TRUST REHAB CLINIC - FOLLOW-UP NOTE
Patient: Suresh Kumar
Age: 59 yrs
Diagnosis: Right Distal Radius (Colles) Fracture - Post-cast stiffness
Surgery Date: 2026-11-18
Rehab Order: POP slab removed today. Cleared for active wrist and elbow mobilization exercises at home.
Physiotherapist: Dr. Meera Menon
Gmail: dr.meera@gmail.com
Contact: +91 9847009900`,
  },
];

function findSubarray(haystack: Uint8Array, needle: Uint8Array, start = 0): number {
  outer: for (let i = start; i <= haystack.length - needle.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer;
    }
    return i;
  }
  return -1;
}

async function tryInflateStream(raw: Uint8Array): Promise<string | null> {
  if (typeof DecompressionStream === "undefined") return null;
  for (const format of ["deflate", "deflate-raw"] as const) {
    try {
      const ds = new DecompressionStream(format);
      const copy = new Uint8Array(raw.byteLength);
      copy.set(raw);
      const stream = new Blob([copy]).stream().pipeThrough(ds);
      const buf = await new Response(stream).arrayBuffer();
      return new TextDecoder("latin1").decode(buf);
    } catch {
      /* try next format */
    }
  }
  return null;
}

function unescapePdfLiteral(s: string): string {
  return s
    .replace(/\\n/g, " ")
    .replace(/\\r/g, " ")
    .replace(/\\t/g, " ")
    .replace(/\\([()\\])/g, "$1")
    .replace(/\\[0-7]{1,3}/g, " ");
}

function extractOperatorsText(content: string): string {
  const parts: string[] = [];
  // Extract literal strings from Tj operators and TJ arrays
  const tjMatches = content.matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)\s*Tj/g);
  for (const m of tjMatches) {
    parts.push(unescapePdfLiteral(m[1]));
  }
  const arrMatches = content.matchAll(/\[(.*?)\]\s*TJ/gs);
  for (const m of arrMatches) {
    const inner = m[1].matchAll(/\(([^()\\]*(?:\\.[^()\\]*)*)\)/g);
    const joined = Array.from(inner, (x) => unescapePdfLiteral(x[1])).join("");
    if (joined.trim()) parts.push(joined);
  }
  return parts.join(" ");
}

async function extractPdfText(buffer: ArrayBuffer): Promise<string> {
  const bytes = new Uint8Array(buffer);
  const enc = new TextEncoder();
  const sMark = enc.encode("stream");
  const eMark = enc.encode("endstream");

  const collected: string[] = [];
  let cursor = 0;

  while (cursor < bytes.length) {
    const sIdx = findSubarray(bytes, sMark, cursor);
    if (sIdx === -1) break;
    let bodyStart = sIdx + sMark.length;
    if (bytes[bodyStart] === 13 && bytes[bodyStart + 1] === 10) bodyStart += 2;
    else if (bytes[bodyStart] === 10 || bytes[bodyStart] === 13) bodyStart += 1;

    const eIdx = findSubarray(bytes, eMark, bodyStart);
    if (eIdx === -1) break;

    let bodyEnd = eIdx;
    while (bodyEnd > bodyStart && (bytes[bodyEnd - 1] === 10 || bytes[bodyEnd - 1] === 13)) {
      bodyEnd -= 1;
    }

    const slice = bytes.subarray(bodyStart, bodyEnd);
    if (slice.length > 0 && slice.length < 2_500_000) {
      const inflated = await tryInflateStream(slice);
      const candidate = inflated ?? new TextDecoder("latin1").decode(slice);
      if (candidate.includes("Tj") || candidate.includes("TJ")) {
        const text = extractOperatorsText(candidate);
        if (text.trim()) collected.push(text);
      }
    }
    cursor = eIdx + eMark.length;
  }

  const combined = collected.join("\n").replace(/\s+/g, " ").trim();
  if (combined.length >= 12) return combined;

  // Fallback: scan readable ASCII lines for uncompressed PDFs/exports
  const rawAscii = new TextDecoder("latin1").decode(bytes);
  const ops = extractOperatorsText(rawAscii).replace(/\s+/g, " ").trim();
  return ops;
}

function readAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ""));
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

async function compressImageToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = reject;
      el.src = url;
    });
    const maxDim = 1200;
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const w = Math.max(1, Math.round(img.width * scale));
    const h = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return readAsDataUrl(file);
    ctx.drawImage(img, 0, 0, w, h);
    return canvas.toDataURL("image/jpeg", 0.8);
  } catch {
    return readAsDataUrl(file);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function extractTextFromFile(file: File): Promise<ExtractedFileResult> {
  const lowerName = file.name.toLowerCase();
  if (file.type.startsWith("image/") || /\.(png|jpe?g|webp|heic)$/i.test(lowerName)) {
    const dataUrl = await compressImageToDataUrl(file);
    return {
      text: file.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "),
      dataUrl,
      kind: "image",
    };
  }

  if (file.type === "application/pdf" || lowerName.endsWith(".pdf")) {
    const buf = await file.arrayBuffer();
    const text = await extractPdfText(buf);
    const dataUrl = file.size <= 2_200_000 ? await readAsDataUrl(file) : undefined;
    return { text, dataUrl, kind: "pdf" };
  }

  const rawText = await file.text();
  if (lowerName.endsWith(".json")) {
    try {
      const parsed = JSON.parse(rawText);
      if (parsed?.patient) {
        const p = parsed.patient;
        const synth = [
          p.name ? `Patient Name: ${p.name}` : "",
          p.age ? `Age: ${p.age}` : "",
          p.condition ? `Diagnosis: ${p.condition}` : "",
          p.affectedSide ? `Side: ${p.affectedSide}` : "",
          p.surgeryDate ? `Surgery Date: ${p.surgeryDate}` : "",
          p.phase ? `Phase: ${p.phase}` : "",
          p.therapistName ? `Physiotherapist: ${p.therapistName}` : "",
          p.therapistEmail ? `Email: ${p.therapistEmail}` : "",
          p.therapistPhone ? `Phone: ${p.therapistPhone}` : "",
        ]
          .filter(Boolean)
          .join("\n");
        return { text: synth, kind: "json" };
      }
    } catch {
      /* treat as plain text */
    }
  }
  return { text: rawText, kind: "text" };
}

function normalizeDateCandidate(raw: string): string | undefined {
  const iso = raw.match(/\b(20\d{2})[-/](\d{1,2})[-/](\d{1,2})\b/);
  if (iso) {
    return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
  }
  const dmy = raw.match(/\b(\d{1,2})[-/](\d{1,2})[-/](20\d{2})\b/);
  if (dmy) {
    return `${dmy[3]}-${dmy[2].padStart(2, "0")}-${dmy[1].padStart(2, "0")}`;
  }
  return undefined;
}

const INJURY_RULES: { id: InjuryCategory; words: string[] }[] = [
  {
    id: "hip_fracture",
    words: [
      "hip fracture",
      "intertrochanteric",
      "trochanter",
      "neck of femur",
      "nof",
      "orif",
      "dhs",
      "pfn",
      "hemiarthroplasty",
      "thr",
      "total hip",
      "femur",
      "ഇടുപ്പ്",
    ],
  },
  {
    id: "knee_rehab",
    words: [
      "knee",
      "tkr",
      "total knee",
      "acl",
      "pcl",
      "meniscus",
      "patella",
      "tibial plateau",
      "മുട്ട്",
    ],
  },
  {
    id: "ankle_fracture",
    words: [
      "ankle",
      "bimalleolar",
      "trimalleolar",
      "malleolus",
      "calcaneus",
      "achilles",
      "talus",
      "കണങ്കാൽ",
    ],
  },
  {
    id: "wrist_colles",
    words: [
      "colles",
      "distal radius",
      "radius fracture",
      "wrist",
      "scaphoid",
      "ulna styloid",
      "മണിബന്ധം",
    ],
  },
  {
    id: "elbow_rehab",
    words: ["elbow", "olecranon", "supracondylar", "radial head", "കൈമുട്ട്"],
  },
  {
    id: "shoulder_rehab",
    words: [
      "shoulder",
      "clavicle",
      "rotator cuff",
      "proximal humerus",
      "frozen shoulder",
      "adhesive capsulitis",
      "തോൾ",
    ],
  },
];

export function parseMedicalHistoryText(rawText: string): ParsedMedicalRecord {
  const clean = rawText.replace(/\r/g, "\n").trim();
  const low = clean.toLowerCase();
  const matchedFields: string[] = [];

  // 1. Name
  let name: string | undefined;
  const nameMatch =
    clean.match(/(?:patient\s*name|patient|name)\s*[:\-]\s*([A-Za-z][A-Za-z.\s]{1,45})/i) ??
    clean.match(/\b(?:Mr\.|Mrs\.|Ms\.|Sri\.|Smt\.)\s*([A-Za-z][A-Za-z.\s]{1,40})/);
  if (nameMatch?.[1]) {
    name = nameMatch[1].split(/\n|age|\/|\d/i)[0].trim().replace(/\s{2,}/g, " ");
    if (name.length >= 2) matchedFields.push("name");
    else name = undefined;
  }

  // 2. Age
  let age: number | undefined;
  const ageMatch =
    clean.match(/(?:age)\s*[:\-]?\s*(\d{1,3})\b/i) ??
    clean.match(/\b(\d{1,3})\s*(?:yrs?|years?|y\/[mf])\b/i);
  if (ageMatch?.[1]) {
    const n = Number(ageMatch[1]);
    if (n >= 5 && n <= 110) {
      age = n;
      matchedFields.push("age");
    }
  }

  // 3. Affected side
  let affectedSide: Side | undefined;
  const hasLeft = /\b(left|lt)\b|\(l\)|ഇടത്/i.test(clean);
  const hasRight = /\b(right|rt)\b|\(r\)|വലത്/i.test(clean);
  if (hasLeft && !hasRight) {
    affectedSide = "left";
    matchedFields.push("affectedSide");
  } else if (hasRight && !hasLeft) {
    affectedSide = "right";
    matchedFields.push("affectedSide");
  } else if (hasLeft && hasRight) {
    // Prefer side closest to Diagnosis/Injury line
    const diagLine =
      clean.match(/(?:diagnosis|condition|injury|impression)\s*[:\-][^\n]+/i)?.[0] ?? "";
    if (/\b(left|lt)\b/i.test(diagLine)) {
      affectedSide = "left";
      matchedFields.push("affectedSide");
    } else if (/\b(right|rt)\b/i.test(diagLine)) {
      affectedSide = "right";
      matchedFields.push("affectedSide");
    }
  }

  // 4. Injury category & condition
  let injuryCategory: InjuryCategory | undefined;
  let bestScore = 0;
  for (const rule of INJURY_RULES) {
    let score = 0;
    for (const w of rule.words) {
      if (low.includes(w)) score += 1;
    }
    if (score > bestScore) {
      bestScore = score;
      injuryCategory = rule.id;
    }
  }
  if (injuryCategory) matchedFields.push("injuryCategory");

  let condition: string | undefined;
  const condMatch = clean.match(
    /(?:diagnosis|condition|procedure|impression|injury)\s*[:\-]\s*([^\n]{4,90})/i
  );
  if (condMatch?.[1]) {
    condition = condMatch[1].trim();
    matchedFields.push("condition");
  } else if (injuryCategory) {
    condition = INJURY_PRESETS.find((p) => p.id === injuryCategory)?.defaultCondition;
    if (condition) matchedFields.push("condition");
  }

  // 5. Surgery date
  let surgeryDate: string | undefined;
  const dateLine =
    clean.match(/(?:surgery\s*date|dos|date\s*of\s*surgery|admission|date)\s*[:\-]?\s*([^\n]{6,25})/i)?.[1] ??
    clean;
  surgeryDate = normalizeDateCandidate(dateLine);
  if (surgeryDate) matchedFields.push("surgeryDate");

  // 6. Safety phase detection (Immobilization takes precedence unless clearance is explicit)
  let phase: RehabPhase | undefined;
  let phaseReason: { ml: string; en: string } | undefined;

  const clearedPhrases = [
    "cast removed",
    "slab removed",
    "pop removed",
    "cleared for active",
    "start physiotherapy",
    "begin physiotherapy",
    "start active",
    "mobilization phase",
    "allow active",
  ];
  const immobPhrases = [
    "immobiliz",
    "pop slab",
    "plaster slab",
    "plaster cast",
    "derotation boot",
    "non-weight bearing",
    "strict bed rest",
    "do not start active",
    "hold exercise",
    "cast in situ",
  ];

  const isNegatedBefore = (idx: number) => {
    const prefix = low.slice(Math.max(0, idx - 24), idx);
    return /\b(?:no|not|never|avoid|without|until|before|do\s+not|don't|cannot|can't)\s*$/i.test(
      prefix.replace(/[^\w\s']/g, " ")
    );
  };

  const hasUnnegatedPhrase = (phrases: string[]) =>
    phrases.some((w) => {
      let from = 0;
      while (from < low.length) {
        const idx = low.indexOf(w, from);
        if (idx === -1) break;
        if (!isNegatedBefore(idx)) return true;
        from = idx + w.length;
      }
      return false;
    });

  const hasCleared = hasUnnegatedPhrase(clearedPhrases);
  const matchedImmob = immobPhrases.find((w) => low.includes(w));
  const hasExplicitPhase = /\bphase\s*[:\-]\s*(immobilization|mobilization)\b/i.exec(clean);

  if (hasExplicitPhase) {
    phase = hasExplicitPhase[1].toLowerCase() as RehabPhase;
    matchedFields.push("phase");
    phaseReason =
      phase === "immobilization"
        ? {
            ml: "റിപ്പോർട്ടിൽ ഇമ്മൊബിലൈസേഷൻ രേഖപ്പെടുത്തിയിട്ടുണ്ട്.",
            en: "Report specifies immobilization phase.",
          }
        : {
            ml: "റിപ്പോർട്ടിൽ മൊബിലൈസേഷൻ രേഖപ്പെടുത്തിയിട്ടുണ്ട്.",
            en: "Report specifies active mobilization phase.",
          };
  } else if (matchedImmob && !hasUnnegatedPhrase(["cast removed", "slab removed", "pop removed", "cleared for active"])) {
    phase = "immobilization";
    matchedFields.push("phase");
    phaseReason = {
      ml: `കുറിപ്പിൽ വിശ്രമ/പ്ലാസ്റ്റർ നിർദ്ദേശം ('${matchedImmob}') കണ്ടെത്തിയതിനാൽ സുരക്ഷയ്ക്കായി ലോക്ക് ചെയ്തു.`,
      en: `Locked in Immobilization because note mentions "${matchedImmob}".`,
    };
  } else if (hasCleared) {
    phase = "mobilization";
    matchedFields.push("phase");
    phaseReason = {
      ml: "സജീവ ഫിസിയോതെറാപ്പി / കാസ്റ്റ് മാറ്റിയതായി കണ്ടെത്തി (Mobilization).",
      en: "Detected clearance for active exercises / cast removal.",
    };
  } else if (matchedImmob) {
    phase = "immobilization";
    matchedFields.push("phase");
    phaseReason = {
      ml: `കുറിപ്പിൽ വിശ്രമ/പ്ലാസ്റ്റർ നിർദ്ദേശം ('${matchedImmob}') കണ്ടെത്തിയതിനാൽ സുരക്ഷയ്ക്കായി ലോക്ക് ചെയ്തു.`,
      en: `Locked in Immobilization because note mentions "${matchedImmob}".`,
    };
  }

  // 7. Physiotherapist contact details
  const emailMatch = clean.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i);
  const therapistEmail = emailMatch?.[0]?.toLowerCase();
  if (therapistEmail) matchedFields.push("therapistEmail");

  const phoneMatch =
    clean.match(/(?:phone|contact|mob|tel|whatsapp|physio[^\n]{0,20})\s*[:\-]?\s*(\+?\d[\d\s-]{8,15}\d)/i)?.[1] ??
    clean.match(/(\+91[\s-]?\d{5}[\s-]?\d{5}|\b[6-9]\d{9}\b)/)?.[1];
  const therapistPhone = phoneMatch?.replace(/\s+/g, " ").trim();
  if (therapistPhone) matchedFields.push("therapistPhone");

  const physioNameMatch = clean.match(
    /(?:physiotherapist|physio|therapist|doctor|dr\.?)\s*[:\-]\s*([^\n,;]{2,45})/i
  );
  let therapistName = physioNameMatch?.[1]?.trim();
  if (!therapistName) {
    const drMatch = clean.match(/\b(Dr\.?\s+[A-Z][A-Za-z.\s]{2,35})/);
    if (drMatch?.[1] && drMatch[1].trim() !== name) {
      therapistName = drMatch[1].trim();
    }
  }
  if (therapistName) matchedFields.push("therapistName");

  return {
    name,
    age,
    affectedSide,
    injuryCategory,
    condition,
    surgeryDate,
    phase,
    phaseReason,
    therapistName,
    therapistEmail,
    therapistPhone,
    matchedFields,
    rawText: clean,
  };
}
