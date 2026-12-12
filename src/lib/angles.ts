import type { Landmark } from "./pose";

/**
 * Geometry only. No thresholds, no judgement: those live in the exercise
 * rules and the rep engine.
 */

/** Interior angle at b, in degrees (0-180). */
export function angleAt(a: Landmark, b: Landmark, c: Landmark): number {
  const v1x = a.x - b.x;
  const v1y = a.y - b.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const dot = v1x * v2x + v1y * v2y;
  const m1 = Math.hypot(v1x, v1y);
  const m2 = Math.hypot(v2x, v2y);
  if (m1 === 0 || m2 === 0) return 180;
  const cos = Math.min(1, Math.max(-1, dot / (m1 * m2)));
  return (Math.acos(cos) * 180) / Math.PI;
}

export function midpoint(a: Landmark, b: Landmark): Landmark {
  return {
    x: (a.x + b.x) / 2,
    y: (a.y + b.y) / 2,
    z: (a.z + b.z) / 2,
    visibility: Math.min(a.visibility ?? 1, b.visibility ?? 1),
  };
}

/** Unsigned angle of segment ab against the vertical axis, in degrees. */
export function tiltFromVertical(a: Landmark, b: Landmark): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return (Math.atan2(Math.abs(dx), Math.abs(dy)) * 180) / Math.PI;
}

/**
 * Hip abduction, lying on the side: how far the measured leg has opened from
 * the trunk line. 0 = legs together, 25 = comfortable lift.
 */
export function hipAbduction(
  shoulder: Landmark,
  hip: Landmark,
  ankle: Landmark
): number {
  // Angle vertex is at the hip so shoulder -> hip -> ankle reads 180 when inline.
  const line = angleAt(shoulder, hip, ankle);
  return Math.max(0, 180 - line);
}

/**
 * Knee flexion: 0 = fully straight, 120 = heel near the buttock.
 * Uses the interior angle at the knee.
 */
export function kneeFlexion(hip: Landmark, knee: Landmark, ankle: Landmark): number {
  return Math.max(0, 180 - angleAt(hip, knee, ankle));
}

/** Heel raise: vertical rise of the ankle relative to the toe, in degrees. */
export function heelRaise(ankle: Landmark, footIndex: Landmark): number {
  return tiltFromVertical(footIndex, ankle);
}

export function smooth(prev: number, next: number, alpha = 0.35): number {
  return prev + alpha * (next - prev);
}
