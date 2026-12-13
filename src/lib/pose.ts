import {
  FilesetResolver,
  PoseLandmarker,
  type NormalizedLandmark,
} from "@mediapipe/tasks-vision";
import type { MeasureKind, Side } from "../types";
import { angleAt, hipAbduction, kneeFlexion, tiltFromVertical } from "./angles";

export type Landmark = NormalizedLandmark;

export interface PoseFrame {
  landmarks: Landmark[];
  /** 0-1, the lowest visibility among the joints this measurement needs. */
  confidence: number;
}

let landmarker: PoseLandmarker | null = null;
let loading: Promise<PoseLandmarker> | null = null;

/**
 * Loads the lite pose model from local bundled static assets (/mediapipe/) so
 * Camera mode works completely offline on the very first run, falling back
 * from GPU to CPU delegate on budget phones if needed.
 */
export async function getLandmarker(): Promise<PoseLandmarker> {
  if (landmarker) return landmarker;
  if (loading) return loading;
  loading = (async () => {
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    try {
      landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "/mediapipe/pose_landmarker_lite.task",
          delegate: "GPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    } catch {
      landmarker = await PoseLandmarker.createFromOptions(fileset, {
        baseOptions: {
          modelAssetPath: "/mediapipe/pose_landmarker_lite.task",
          delegate: "CPU",
        },
        runningMode: "VIDEO",
        numPoses: 1,
        minPoseDetectionConfidence: 0.5,
        minPosePresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    }
    return landmarker;
  })().catch((err) => {
    loading = null;
    throw err;
  });
  return loading;
}

/** MediaPipe indices we use. */
export const LM = {
  lShoulder: 11,
  rShoulder: 12,
  lElbow: 13,
  rElbow: 14,
  lWrist: 15,
  rWrist: 16,
  lIndex: 19,
  rIndex: 20,
  lHip: 23,
  rHip: 24,
  lKnee: 25,
  rKnee: 26,
  lAnkle: 27,
  rAnkle: 28,
  lFoot: 31,
  rFoot: 32,
} as const;

function sideIndices(side: Side) {
  return side === "left"
    ? {
        shoulder: LM.lShoulder,
        elbow: LM.lElbow,
        wrist: LM.lWrist,
        index: LM.lIndex,
        hip: LM.lHip,
        knee: LM.lKnee,
        ankle: LM.lAnkle,
        foot: LM.lFoot,
      }
    : {
        shoulder: LM.rShoulder,
        elbow: LM.rElbow,
        wrist: LM.rWrist,
        index: LM.rIndex,
        hip: LM.rHip,
        knee: LM.rKnee,
        ankle: LM.rAnkle,
        foot: LM.rFoot,
      };
}

export interface Measurement {
  value: number;
  confidence: number;
  ok: boolean;
}

/**
 * Turns 33 landmarks into the single number the rep engine watches.
 *
 * If the requested side is not visible (the patient lies the other way, or the
 * camera is mirrored), the other side is used and `flipped` is true so the UI
 * can say so instead of silently measuring the wrong leg.
 */
export function measure(
  landmarks: Landmark[],
  kind: MeasureKind,
  side: Side
): Measurement & { flipped: boolean } {
  const pick = (s: Side) => {
    const idx = sideIndices(s);
    return {
      shoulder: landmarks[idx.shoulder],
      elbow: landmarks[idx.elbow],
      wrist: landmarks[idx.wrist],
      index: landmarks[idx.index],
      hip: landmarks[idx.hip],
      knee: landmarks[idx.knee],
      ankle: landmarks[idx.ankle],
      foot: landmarks[idx.foot],
    };
  };

  const isArm =
    kind === "elbow_flexion" ||
    kind === "shoulder_abduction" ||
    kind === "wrist_extension";

  const needsShoulder = isArm || kind === "hip_abduction";

  const conf = (p: ReturnType<typeof pick>) =>
    isArm
      ? Math.min(
          p.shoulder?.visibility ?? 0,
          p.elbow?.visibility ?? 0,
          p.wrist?.visibility ?? 0
        )
      : Math.min(
          needsShoulder ? (p.shoulder?.visibility ?? 0) : 1,
          p.hip?.visibility ?? 0,
          p.knee?.visibility ?? 0,
          p.ankle?.visibility ?? 0
        );

  let useSide = side;
  let p = pick(side);
  let flipped = false;
  const other: Side = side === "left" ? "right" : "left";
  if (conf(p) < 0.5 && conf(pick(other)) > conf(p)) {
    p = pick(other);
    useSide = other;
    flipped = true;
  }

  const c = conf(p);
  if (c < 0.45 || (isArm ? !p.shoulder || !p.elbow || !p.wrist : !p.hip || !p.knee || !p.ankle)) {
    return { value: 0, confidence: c, ok: false, flipped };
  }

  let value = 0;
  switch (kind) {
    case "knee_flexion":
      value = kneeFlexion(p.hip, p.knee, p.ankle);
      break;
    case "knee_extension_deficit":
      // 0 = fully straight. Anything above is lag.
      value = Math.max(0, kneeFlexion(p.hip, p.knee, p.ankle));
      break;
    case "hip_abduction":
      value = hipAbduction(p.shoulder ?? p.hip, p.hip, p.ankle);
      break;
    case "ankle_pump":
      // Foot roughly square to the shin reads about 90; pulling the toes up
      // adds dorsiflexion.
      value = Math.max(
        0,
        angleAt(p.knee, p.ankle, p.foot ?? p.knee) - 90
      );
      break;
    case "heel_raise":
      value = Math.max(0, 75 - tiltFromVertical(p.ankle, p.foot ?? p.knee));
      break;
    case "elbow_flexion":
      value = Math.max(0, 180 - angleAt(p.shoulder, p.elbow, p.wrist));
      break;
    case "shoulder_abduction":
      value = Math.max(0, angleAt(p.hip ?? p.shoulder, p.shoulder, p.elbow));
      break;
    case "wrist_extension":
      value = Math.max(
        0,
        180 - angleAt(p.elbow, p.wrist, p.index ?? p.elbow)
      );
      break;
  }

  return { value, confidence: c, ok: true, flipped };
}

/** Draws a minimal skeleton; enough to show tracking is live. */
export function drawSkeleton(
  ctx: CanvasRenderingContext2D,
  landmarks: Landmark[],
  w: number,
  h: number,
  color = "#34D399"
) {
  const edges: [number, number][] = [
    [23, 24], [23, 25], [25, 27], [24, 26], [26, 28],
    [11, 23], [12, 24], [11, 12], [27, 31], [28, 32],
    [11, 13], [13, 15], [12, 14], [14, 16],
  ];
  ctx.clearRect(0, 0, w, h);
  ctx.lineWidth = 4;
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  for (const [a, b] of edges) {
    const p = landmarks[a];
    const q = landmarks[b];
    if (!p || !q) continue;
    if ((p.visibility ?? 0) < 0.5 || (q.visibility ?? 0) < 0.5) continue;
    ctx.beginPath();
    ctx.moveTo(p.x * w, p.y * h);
    ctx.lineTo(q.x * w, q.y * h);
    ctx.stroke();
  }
  for (const i of [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]) {
    const p = landmarks[i];
    if (!p || (p.visibility ?? 0) < 0.5) continue;
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 6, 0, Math.PI * 2);
    ctx.fill();
  }
}
