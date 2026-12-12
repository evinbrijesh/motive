// Simulation test for the rep counter. Run: node scripts/test-rep.mjs
// Builds the engine with the esbuild that ships with Vite, then feeds it
// synthetic angle streams: full reps, half reps, over-limit reps, sensor
// noise at rest, and isometric holds.
import { build } from "esbuild";
import { pathToFileURL } from "node:url";
import { rmSync } from "node:fs";

const out = "/tmp/rep.bundle.mjs";
await build({
  entryPoints: ["src/lib/repEngine.ts"],
  bundle: true,
  format: "esm",
  outfile: out,
  logLevel: "error",
});
const { RepCounter } = await import(pathToFileURL(out).href);

let failures = 0;
const check = (label, got, want) => {
  const ok = got === want;
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: got ${got}, want ${want}`);
};

const flexion = {
  measure: "knee_flexion",
  restAngle: 5,
  targetAngle: 60,
  safeLimit: 90,
  holdSeconds: 0,
  tolerance: 4,
};

function runReps(peaks) {
  const c = new RepCounter(flexion);
  let now = 0;
  for (const peak of peaks) {
    for (let i = 0; i <= 20; i++) {
      now += 50;
      c.update(5 + (peak - 5) * (i / 20), now, 50);
    }
    for (let i = 20; i >= 0; i--) {
      now += 50;
      c.update(5 + (peak - 5) * (i / 20), now, 50);
    }
  }
  return c;
}

const full = runReps([65, 65, 65]);
check("3 full reps counted", full.total, 3);
check("quality of full reps", Math.round(full.quality * 100), 100);

const half = runReps([40, 40]);
check("2 half reps not counted", half.total, 0);

const over = runReps([95, 95]);
check("over-limit reps not counted", over.total, 0);

// A single rep that goes up and stops (no return) must not count.
const partial = new RepCounter(flexion);
let t = 0;
for (let i = 0; i <= 20; i++) {
  t += 50;
  partial.update(5 + 60 * (i / 20), t, 50);
}
check("unfinished rep not counted", partial.total, 0);

// Sensor noise around rest must not count.
const noise = new RepCounter(flexion);
let nt = 0;
for (let i = 0; i < 300; i++) {
  nt += 33;
  noise.update(5 + Math.sin(i / 3) * 3, nt, 33);
}
check("noise at rest not counted", noise.total, 0);

// Isometric: 5 s holds, 10 holds in 80 s.
const iso = new RepCounter({
  measure: "hip_abduction",
  restAngle: 0,
  targetAngle: 0,
  safeLimit: 5,
  holdSeconds: 5,
  tolerance: 2,
});
let s = 0;
for (let j = 0; j < 800; j++) {
  s += 100;
  iso.update(0.5, s, 100);
}
// 80 s of holding at a 5 s rule = 16 counted holds.
check("isometric holds counted", iso.total, 16);

// Descending rule: seated knee extension 90 -> 5, short holds.
const seated = new RepCounter({
  measure: "knee_flexion",
  restAngle: 90,
  targetAngle: 5,
  safeLimit: 0,
  holdSeconds: 2,
  tolerance: 5,
});
let st = 0;
for (let rep = 0; rep < 4; rep++) {
  // down over 1 s
  for (let i = 0; i <= 20; i++) {
    st += 50;
    seated.update(90 - 85 * (i / 20), st, 50);
  }
  // hold at full extension for 3 s (the rule asks for 2 s)
  for (let i = 0; i < 60; i++) {
    st += 50;
    seated.update(5, st, 50);
  }
  // back up over 1 s
  for (let i = 20; i >= 0; i--) {
    st += 50;
    seated.update(90 - 85 * (i / 20), st, 50);
  }
}
check("seated extension reps (with 2 s hold)", seated.total, 4);

// Same movement without the hold must not count.
const seatedNoHold = new RepCounter({
  measure: "knee_flexion",
  restAngle: 90,
  targetAngle: 5,
  safeLimit: 0,
  holdSeconds: 2,
  tolerance: 5,
});
let nh = 0;
for (let rep = 0; rep < 4; rep++) {
  for (let i = 0; i <= 20; i++) {
    nh += 50;
    seatedNoHold.update(90 - 85 * (i / 20), nh, 50);
  }
  for (let i = 20; i >= 0; i--) {
    nh += 50;
    seatedNoHold.update(90 - 85 * (i / 20), nh, 50);
  }
}
check("seated extension without hold not counted", seatedNoHold.total, 0);

rmSync(out, { force: true });
console.log(failures ? `\n${failures} failing` : "\nall passing");
process.exit(failures ? 1 : 0);
