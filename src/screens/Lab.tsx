import { useState } from "react";
import { Demo3D, MOTION } from "../components/Demo3D";
import { EXERCISE_ANATOMY } from "../data/anatomy";
import { EXERCISES } from "../data/exercises";
import type { ExerciseId, Side } from "../types";

/**
 * Dev inspection workbench at /?lab=1.
 * Uses a single WebGL Canvas to inspect all 13 exercises, phases, and sides
 * without exceeding browser WebGL context limits.
 */
export function Lab() {
  const ids = Object.keys(EXERCISES) as ExerciseId[];
  const params = new URLSearchParams(window.location.search);
  const initialId = (params.get("id") as ExerciseId | null) ?? ids[0];
  const pParam = params.get("p");

  const [selected, setSelected] = useState<ExerciseId>(
    EXERCISES[initialId] ? initialId : ids[0]
  );
  const [side, setSide] = useState<Side>("right");
  const [phase, setPhase] = useState<number | undefined>(
    pParam !== null && !Number.isNaN(Number(pParam)) ? Number(pParam) : 0.85
  );

  const exercise = { ...EXERCISES[selected], side };
  const anatomy = EXERCISE_ANATOMY[selected];
  const motion = MOTION[selected];

  return (
    <div className="mx-auto min-h-dvh max-w-4xl space-y-4 bg-paper p-4">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-extrabold text-ink">
            Motive 3D Anatomy Workbench
          </h1>
          <p className="text-xs text-slate">
            Single-WebGL inspector · {ids.length} exercises · {motion.posture} ·{" "}
            {motion.joint}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-full bg-white p-0.5 text-xs font-semibold ring-1 ring-ink/10">
            {(["right", "left"] as const).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setSide(s)}
                className={`rounded-full px-3 py-1 capitalize ${
                  side === s ? "bg-ink text-white" : "text-ink/60"
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex rounded-full bg-white p-0.5 text-xs font-semibold ring-1 ring-ink/10">
            {[
              { label: "Live", value: undefined },
              { label: "0%", value: 0 },
              { label: "50%", value: 0.5 },
              { label: "85%", value: 0.85 },
              { label: "100%", value: 1 },
            ].map((opt) => (
              <button
                key={opt.label}
                type="button"
                onClick={() => setPhase(opt.value)}
                className={`rounded-full px-2.5 py-1 ${
                  phase === opt.value ? "bg-moss text-white" : "text-ink/60"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      <div className="flex flex-wrap gap-1.5">
        {ids.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => setSelected(id)}
            className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
              id === selected
                ? "bg-moss text-white shadow-sm"
                : "bg-white text-ink/65 ring-1 ring-ink/10 hover:text-ink"
            }`}
          >
            {id}
          </button>
        ))}
      </div>

      <Demo3D key={`${selected}-${side}`} exercise={exercise} height={520} phase={phase} lang="en" />

      <div className="grid gap-3 rounded-2xl border border-line bg-white p-4 text-xs sm:grid-cols-3">
        <div>
          <p className="font-bold text-slate">Muscle target</p>
          <p className="mt-1 font-semibold text-ink">{anatomy.activeSummary.en}</p>
        </div>
        <div>
          <p className="font-bold text-slate">ROM & limits</p>
          <p className="mt-1 font-mono font-semibold text-ink">
            {exercise.angle.restAngle}° to {exercise.angle.targetAngle}° (safe{" "}
            {exercise.angle.safeLimit}°)
          </p>
        </div>
        <div>
          <p className="font-bold text-slate">Posture & driver</p>
          <p className="mt-1 font-semibold text-ink">
            {motion.posture} · {motion.joint} · {side} side
          </p>
        </div>
      </div>
    </div>
  );
}
