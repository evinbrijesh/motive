# Motive

**The reason to move.** A Malayalam-first home physiotherapy app: it guides the
prescribed exercises, checks the movement with the phone camera, and sends a
one-page report to the physiotherapist.

Built for TechX CogniCraft 2026 (Water Metro Edition), Track 01. The product
requirement document is in [`docs/`](./docs).

## What works today

| Area | State |
| --- | --- |
| Patient setup (family member or physio) | working |
| Ten-exercise library with angle rules and safe limits | working |
| Session flow: pain before, exercise, pain after | working |
| Rep counting from camera angles (MediaPipe Pose Landmarker) | working, tested |
| Safe-limit stop, skipped reps never count | working, tested |
| Animated movement demonstration per exercise | working |
| Malayalam voice (recorded clips, then browser TTS) | working |
| Malayalam speech input for the help button | working, phrase-list matching |
| Local storage (IndexedDB) and session history | working |
| Progress charts (peak angle and pain) | working |
| Physiotherapist plan editor | working |
| PDF report and WhatsApp share | working |

Not in v0.1: accounts, any server, 3D rigged demonstration, automatic
red-flag detection beyond the pain rule.

## Run it

```bash
pnpm install
pnpm dev          # http://localhost:5173
pnpm typecheck
pnpm test:rep     # rep-counting simulation, no camera needed
pnpm build
```

The camera needs HTTPS. On the phone, open the dev server through a tunnel
(the Manus forwarding URL, Cloudflare quick tunnel, or ngrok) and allow that
host in `vite.config.ts`. Without a camera the app still runs and the demo
figure still plays; it is the intended fallback, not an error.

## How the movement check works

1. `src/lib/pose.ts` runs MediaPipe Pose Landmarker on the video element, in
   memory. Nothing is recorded, stored or uploaded.
2. `src/lib/angles.ts` turns 33 landmarks into one number: knee flexion, hip
   abduction, ankle pump or heel raise.
3. `src/lib/repEngine.ts` counts reps from that number. A rep counts only when
   the patient reaches the target and returns to rest (or holds, for
   isometrics). Half reps, noise, and reps that cross the clinician's safe limit
   never count.
4. The patient sees the count, one short Malayalam cue, and nothing else.

The engine is deliberately separate from the UI, so it can be tested without a
camera: `scripts/test-rep.mjs` feeds it synthetic angle streams.

## Where things live

```
src/
  types.ts               domain model (patient, plan, exercise, session)
  data/exercises.ts      the ten exercises, angle rules, safe limits, Malayalam text
  data/strings.ts        every sentence the app says, in one file for review
  lib/pose.ts            MediaPipe loader, measurement, skeleton drawing
  lib/angles.ts          geometry
  lib/repEngine.ts       rep state machine
  lib/voice.ts           Malayalam speech out, phrase matching in
  lib/db.ts              IndexedDB (Dexie)
  lib/report.ts          physiotherapist PDF
  components/            camera, demo figure, help sheet, UI primitives
  screens/               setup, home, session, summary, progress, therapist
scripts/test-rep.mjs     rep-counting simulation
```

## Safety rules the code enforces

- The app never prescribes, never diagnoses, never explains why something hurts.
- The physio sets exercises, reps, targets and safe limits; the app only
  delivers and measures.
- Crossing a safe limit pauses the exercise with numbers and a choice, and the
  rep is not counted.
- Pain 7 or above, or pain that rose by 3 or more, ends the session and shows a
  call card.
- Verdicts use numbers, never the words "wrong" or "failed".

## Next

- 3D rigged demonstration (React Three Fiber) behind the same angle model.
- Physio web view that receives the report and edits the plan.
- Malayalam font embedded in the PDF, so the report can be Malayalam too.
- Generalise the engine beyond hip fracture (knee replacement, stroke,
  sports return-to-play).
