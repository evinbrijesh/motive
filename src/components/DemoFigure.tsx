import { useEffect, useRef } from "react";
import type { Exercise, ExerciseId } from "../types";

/**
 * Animated movement demonstration.
 *
 * A deterministic 2D figure, not a video: it moves exactly between the rest
 * angle and the patient's own target angle, so the demo teaches the number the
 * camera will check. (The 3D version with a rigged human comes after v0.1; the
 * angles are identical, so this file is the seam to swap.)
 */

type Mode = "knee" | "hip" | "ankle";

const CFG: Record<ExerciseId, { mode: Mode; sign: 1 | -1; hip: [number, number]; scale: number }> = {
  ankle_pump: { mode: "ankle", sign: 1, hip: [70, 60], scale: 1 },
  quad_set: { mode: "knee", sign: -1, hip: [55, 120], scale: 1 },
  isometric_adduction: { mode: "hip", sign: -1, hip: [55, 110], scale: 1 },
  heel_slide: { mode: "knee", sign: -1, hip: [55, 130], scale: 1 },
  terminal_knee_extension: { mode: "knee", sign: -1, hip: [55, 125], scale: 1 },
  seated_knee_extension: { mode: "knee", sign: 1, hip: [45, 80], scale: 1 },
  sit_to_stand: { mode: "knee", sign: 1, hip: [50, 95], scale: 0.95 },
  side_lying_hip_abduction: { mode: "hip", sign: -1, hip: [60, 140], scale: 1 },
  standing_hip_abduction: { mode: "hip", sign: -1, hip: [70, 70], scale: 1 },
  heel_raise: { mode: "ankle", sign: -1, hip: [80, 50], scale: 1 },
  elbow_flexion: { mode: "knee", sign: -1, hip: [60, 85], scale: 0.95 },
  shoulder_abduction: { mode: "hip", sign: -1, hip: [70, 75], scale: 0.95 },
  wrist_extension: { mode: "ankle", sign: -1, hip: [60, 95], scale: 0.95 },
};

const D = Math.PI / 180;
const THIGH = 52;
const SHANK = 52;

export function DemoFigure({
  exercise,
  playing = true,
  size = 220,
}: {
  exercise: Exercise;
  playing?: boolean;
  size?: number;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const cfg = CFG[exercise.id];

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = size * dpr;
    canvas.height = size * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);

    const rest = exercise.angle.restAngle;
    const target = exercise.angle.targetAngle;
    const span = target - rest;
    const period = exercise.angle.holdSeconds
      ? 2200 + exercise.angle.holdSeconds * 1000
      : 2400;

    let raf = 0;
    const start = performance.now();

    const draw = (now: number) => {
      const t = ((now - start) % period) / period;
      // Ease in, hold at target, ease out.
      const s = t < 0.45 ? t / 0.45 : t < 0.65 ? 1 : 1 - (t - 0.65) / 0.35;
      const eased = s * s * (3 - 2 * s);
      const angle = rest + span * eased;

      ctx.clearRect(0, 0, size, size);
      const [hx, hy] = cfg.hip;
      const x = (v: number) => v * (size / 200);
      const y = (v: number) => v * (size / 200);

      // Floor / bed line
      ctx.strokeStyle = "#E5E7EB";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x(20), y(185));
      ctx.lineTo(x(185), y(185));
      ctx.stroke();

      // Trunk
      ctx.strokeStyle = "#9CA3AF";
      ctx.lineWidth = 8;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x(hx), y(hy));
      ctx.lineTo(x(hx - 28), y(hy - 48));
      ctx.stroke();

      // Thigh
      const kneeX = hx + THIGH;
      const kneeY = hy;
      ctx.strokeStyle = "#0F6B4F";
      ctx.beginPath();
      ctx.moveTo(x(hx), y(hy));
      ctx.lineTo(x(kneeX), y(kneeY));
      ctx.stroke();

      // Shank and foot
      let shankAngle: number;
      let footAngle: number;
      if (cfg.mode === "knee") {
        shankAngle = cfg.sign * angle;
        footAngle = shankAngle + 90;
      } else if (cfg.mode === "hip") {
        shankAngle = 0;
        footAngle = 90;
      } else {
        shankAngle = 0;
        footAngle = 90 - cfg.sign * angle;
      }

      const aX = kneeX + SHANK * Math.cos(shankAngle * D);
      const aY = kneeY + SHANK * Math.sin(shankAngle * D);
      ctx.strokeStyle = "#0F6B4F";
      ctx.beginPath();
      ctx.moveTo(x(kneeX), y(kneeY));
      ctx.lineTo(x(aX), y(aY));
      ctx.stroke();

      // Foot
      ctx.lineWidth = 6;
      ctx.strokeStyle = "#B45309";
      ctx.beginPath();
      ctx.moveTo(x(aX), y(aY));
      ctx.lineTo(
        x(aX + 18 * Math.cos(footAngle * D)),
        y(aY + 18 * Math.sin(footAngle * D))
      );
      ctx.stroke();

      // Hip abduction draws the whole leg lifting from the hip
      if (cfg.mode === "hip") {
        ctx.strokeStyle = "#0F6B4F";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.moveTo(x(hx), y(hy));
        const up = -cfg.sign * angle;
        ctx.lineTo(x(hx + 95 * Math.cos(up * D)), y(hy + 95 * Math.sin(up * D)));
        ctx.stroke();
      }

      // Joints
      ctx.fillStyle = "#111827";
      for (const [px, py] of [
        [hx, hy],
        [kneeX, kneeY],
        [aX, aY],
      ]) {
        ctx.beginPath();
        ctx.arc(x(px), y(py), 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Target angle label
      ctx.fillStyle = "#0F6B4F";
      ctx.font = "600 13px Inter, system-ui, sans-serif";
      ctx.fillText(`${Math.round(angle)}°`, x(150), y(28));

      if (playing) raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [exercise, playing, size]);

  return (
    <canvas
      ref={ref}
      style={{ width: size, height: size }}
      className="rounded-2xl bg-white"
      aria-label={`Animated demonstration of ${exercise.name.en}`}
    />
  );
}
