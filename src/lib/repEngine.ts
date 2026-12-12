import type { AngleRule, RepResult } from "../types";

export type Phase = "idle" | "rest" | "moving" | "hold" | "over";

/** Message keys the session player speaks. */
export type CueKey = "good" | "aBitMore" | "slowDown" | "tooFar" | "keepStill" | null;

export interface EngineUpdate {
  reps: number;
  phase: Phase;
  /** 0-1, how far the current rep is toward the target. */
  progress: number;
  /** True when the angle crossed the clinician's ceiling. */
  overLimit: boolean;
  cue: CueKey;
  reps_list: RepResult[];
}

/**
 * Counts reps from a stream of angles.
 *
 * Rules:
 * - A rep counts only when the patient comes back to rest after reaching the
 *   target (or after holding, for isometrics). Half-reps never count.
 * - Hysteresis (`tolerance`) stops sensor noise double-counting.
 * - Crossing the clinician's safe limit raises `overLimit`; the UI pauses and
 *   asks, it never says "wrong".
 */
export class RepCounter {
  private readonly rule: AngleRule;
  private readonly direction: 1 | -1 | 0;
  private phase: Phase = "idle";
  private armed = false;
  private holdMs = 0;
  private repStart = 0;
  private reps = 0;
  private peak = 0;
  private reachedCurrent = false;
  /** True if this rep went past the clinician's ceiling; such reps never count. */
  private violated = false;
  private list: RepResult[] = [];
  private lastCueAt = 0;

  constructor(rule: AngleRule) {
    this.rule = rule;
    const d = rule.targetAngle - rule.restAngle;
    this.direction = Math.abs(d) < rule.tolerance ? 0 : d > 0 ? 1 : -1;
  }

  /** How far toward the target we are, 0-1. */
  private fraction(value: number): number {
    if (this.direction === 0) return 1;
    const span = Math.abs(this.rule.targetAngle - this.rule.restAngle);
    if (span === 0) return 1;
    const f = ((value - this.rule.restAngle) * this.direction) / span;
    return Math.max(0, Math.min(1, f));
  }

  private atTarget(value: number): boolean {
    const { targetAngle, tolerance } = this.rule;
    return Math.abs(value - targetAngle) <= tolerance * 1.5;
  }

  private atRest(value: number): boolean {
    const { restAngle, tolerance } = this.rule;
    if (this.direction === 0) return true;
    const passed =
      this.direction === 1 ? value <= restAngle + tolerance : value >= restAngle - tolerance;
    return passed;
  }

  private over(value: number): boolean {
    const { safeLimit, targetAngle, tolerance } = this.rule;
    if (safeLimit === 0) return false;
    // For hip flexion the ceiling is above the target; for extension the
    // ceiling is the target itself, so it is handled by atTarget.
    return safeLimit > targetAngle && value > safeLimit + tolerance;
  }

  update(value: number, now: number, dtMs: number): EngineUpdate {
    const dt = Math.min(dtMs, 100); // ignore gaps after a tab switch
    let cue: CueKey = null;
    this.peak = Math.max(this.peak, this.direction === -1 ? 180 - value : value);

    const overLimit = this.over(value);

    if (this.direction === 0) {
      // Isometric: the rep is the hold.
      const inBand = Math.abs(value - this.rule.restAngle) <= this.rule.tolerance * 2;
      if (inBand) {
        if (this.phase !== "hold") {
          this.phase = "hold";
          this.holdMs = 0;
        }
        this.holdMs += dt;
        if (this.holdMs >= this.rule.holdSeconds * 1000) {
          this.completeRep(now, value);
          cue = "good";
          this.holdMs = 0;
          this.phase = "rest";
        }
      } else {
        this.phase = "moving";
      }
      return this.result(cue, overLimit);
    }

    if (overLimit) {
      this.phase = "over";
      this.violated = true;
      cue = "tooFar";
      return this.result(cue, overLimit);
    }

    if (this.phase === "over" && !overLimit) this.phase = "moving";

    if (this.atTarget(value)) {
      if (!this.armed) this.armed = true;
      if (this.phase !== "hold") {
        this.phase = "hold";
        this.holdMs = 0;
        this.repStart = this.repStart || now;
      }
      this.holdMs += dt;
      if (!this.reachedCurrent) {
        this.reachedCurrent = true;
        cue = "good";
      }
      if (this.holdMs < this.rule.holdSeconds * 1000) {
        return this.result(cue, false);
      }
    } else if (this.fraction(value) > 0.15) {
      if (this.phase === "idle" || this.phase === "rest") {
        this.phase = "moving";
        this.repStart = now;
        this.reachedCurrent = false;
        this.violated = false;
      }
      if (this.fraction(value) > 0.7 && !this.reachedCurrent) {
        cue = "aBitMore";
      }
    }

    if (this.atRest(value) && this.armed) {
      const holdOk = this.holdMs >= this.rule.holdSeconds * 1000;
      if (this.reachedCurrent && holdOk && !this.violated) {
        this.completeRep(now, value);
      } else if (this.reachedCurrent && !holdOk) {
        cue = "slowDown";
      }
      this.armed = false;
      this.holdMs = 0;
      this.violated = false;
      this.phase = "rest";
      this.reachedCurrent = false;
      this.repStart = 0;
    } else if (this.phase === "idle") {
      this.phase = "rest";
    }

    return this.result(cue, false);
  }

  private completeRep(now: number, value: number) {
    const index = this.reps + 1;
    this.reps = index;
    this.list.push({
      index,
      peakAngle: Math.round(this.direction === -1 ? 180 - this.peak : this.peak),
      reachedTarget: this.reachedCurrent || this.direction === 0,
      durationMs: this.repStart ? now - this.repStart : 0,
    });
    this.reachedCurrent = false;
    this.violated = false;
  }

  private result(cue: CueKey, overLimit: boolean): EngineUpdate {
    // Cues are throttled so the voice does not talk over the patient.
    const now = Date.now();
    if (cue && now - this.lastCueAt < 1400) cue = null;
    if (cue) this.lastCueAt = now;
    return {
      reps: this.reps,
      phase: this.phase,
      progress: this.fraction(this.peak),
      overLimit,
      cue,
      reps_list: this.list,
    };
  }

  get peakAngle(): number {
    return Math.round(this.direction === -1 ? 180 - this.peak : this.peak);
  }

  /** Reps counted so far. */
  get total(): number {
    return this.reps;
  }

  /** Every counted rep, for the report. */
  get results(): RepResult[] {
    return this.list;
  }

  get quality(): number {
    if (!this.list.length) return 0;
    return this.list.filter((r) => r.reachedTarget).length / this.list.length;
  }
}
