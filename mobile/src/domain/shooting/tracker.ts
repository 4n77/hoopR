/**
 * Live shot tracker (section 6.2). Consumes per-frame detections and emits shot events.
 *
 * Image space logic (normalised, y down):
 *   1. Keep a single ball track (gated nearest-neighbour association).
 *   2. An attempt is ARMED when the ball enters the zone above the rim.
 *   3. When the ball next crosses the rim plane going down, interpolate where it crossed.
 *      Inside the ring = make. Outside = miss.
 *   4. A short settle window handles rim bounces (ball rises above the rim again -> keep watching).
 *   5. The release point is found by walking the ball track back to the start of its upward flight;
 *      the shooter is the person box nearest the ball at that moment. Their feet (bottom-centre of
 *      the box) go through the calibration homography to get the court location.
 *
 * Nothing here guesses silently: shots whose ball track was lost or whose shooter could not be
 * placed get a lower confidence and a null location, and the UI shows them as such.
 */
import type { Point } from '../court';
import type { Box, Detection, FrameDetections } from '../../vision/types';

export interface RimRegion {
  /** centre of the ring in normalised image coords */
  cx: number;
  cy: number;
  /** half-width of the ring opening in normalised image units */
  halfWidth: number;
}

export interface TrackerConfig {
  rim: RimRegion;
  minBallScore: number;
  minPersonScore: number;
  /** Max ball jump between consecutive frames, in rim half-widths per 33ms. */
  ballGate: number;
  /** How far above the rim (in rim half-widths) still counts as "above the rim". */
  aboveRimHeight: number;
  /** Horizontal half-band (in rim half-widths) for the above-rim zone. */
  aboveRimBand: number;
  settleMs: number;
  armTimeoutMs: number;
  cooldownMs: number;
  /** Let the detector's rim box refine the calibrated ring position. */
  followDetectedRim: boolean;
}

export const DEFAULT_TRACKER_CONFIG: Omit<TrackerConfig, 'rim'> = {
  minBallScore: 0.35,
  minPersonScore: 0.4,
  ballGate: 6,
  aboveRimHeight: 10,
  aboveRimBand: 4,
  settleMs: 450,
  armTimeoutMs: 2500,
  cooldownMs: 700,
  followDetectedRim: true,
};

export interface ShotEvent {
  t: number;
  made: boolean;
  /** Feet of the shooter at release, normalised image coords. null if no shooter could be placed. */
  shooterFeet: Point | null;
  releaseT: number | null;
  confidence: number;
  reason: 'THROUGH_RING' | 'OUTSIDE_RING' | 'BALL_LOST';
}

interface BallPoint {
  t: number;
  x: number;
  y: number;
  score: number;
}

interface Armed {
  since: number;
  releaseT: number | null;
  shooterFeet: Point | null;
  shooterScore: number;
  pending: { t: number; made: boolean; crossX: number } | null;
}

const HISTORY_MS = 3000;

export class ShotTracker {
  private cfg: TrackerConfig;
  private ball: BallPoint[] = [];
  private people: { t: number; boxes: Detection[] }[] = [];
  private armed: Armed | null = null;
  private cooldownUntil = 0;
  private lastT = 0;

  constructor(config: Partial<TrackerConfig> & { rim: RimRegion }) {
    this.cfg = { ...DEFAULT_TRACKER_CONFIG, ...config };
  }

  get rim(): RimRegion {
    return this.cfg.rim;
  }

  get isArmed(): boolean {
    return this.armed != null;
  }

  /** Feed one frame. Returns any shots that resolved on this frame. */
  push(frame: FrameDetections): ShotEvent[] {
    const { t } = frame;
    this.lastT = t;
    const events: ShotEvent[] = [];

    this.refineRim(frame.detections);
    const persons = frame.detections.filter((d) => d.cls === 'person' && d.score >= this.cfg.minPersonScore);
    this.people.push({ t, boxes: persons });
    while (this.people.length && this.people[0].t < t - HISTORY_MS) this.people.shift();

    const ball = this.associateBall(t, frame.detections);
    if (ball) {
      this.ball.push(ball);
    }
    while (this.ball.length && this.ball[0].t < t - HISTORY_MS) this.ball.shift();

    const ev = this.step(t, ball);
    if (ev) events.push(ev);
    return events;
  }

  /** Call when no frames arrive (e.g. paused) to flush a pending result. */
  flush(): ShotEvent[] {
    if (this.armed?.pending) {
      const ev = this.resolve(this.armed.pending.made, this.lastT);
      return ev ? [ev] : [];
    }
    this.armed = null;
    return [];
  }

  reset(rim?: RimRegion) {
    if (rim) this.cfg.rim = rim;
    this.ball = [];
    this.people = [];
    this.armed = null;
    this.cooldownUntil = 0;
  }

  private refineRim(dets: Detection[]) {
    if (!this.cfg.followDetectedRim) return;
    const rim = this.cfg.rim;
    const candidates = dets.filter(
      (d) => d.cls === 'rim' && d.score >= 0.5 && Math.hypot(d.cx - rim.cx, d.cy - rim.cy) < rim.halfWidth * 3,
    );
    if (candidates.length === 0) return;
    const best = candidates.reduce((a, b) => (b.score > a.score ? b : a));
    // Slow exponential smoothing so one bad box cannot move the ring.
    const k = 0.1;
    this.cfg.rim = {
      cx: rim.cx + (best.cx - rim.cx) * k,
      cy: rim.cy + (best.cy - rim.cy) * k,
      halfWidth: rim.halfWidth + (best.w / 2 - rim.halfWidth) * k,
    };
  }

  private associateBall(t: number, dets: Detection[]): BallPoint | null {
    const balls = dets.filter((d) => d.cls === 'ball' && d.score >= this.cfg.minBallScore);
    if (balls.length === 0) return null;
    const last = this.ball[this.ball.length - 1];
    if (last && t - last.t < 500) {
      const prev = this.ball[this.ball.length - 2];
      const dt = t - last.t;
      // constant-velocity prediction
      const vx = prev ? (last.x - prev.x) / Math.max(1, last.t - prev.t) : 0;
      const vy = prev ? (last.y - prev.y) / Math.max(1, last.t - prev.t) : 0;
      const px = last.x + vx * dt;
      const py = last.y + vy * dt;
      const gate = this.cfg.rim.halfWidth * this.cfg.ballGate * Math.max(1, dt / 33);
      let best: Detection | null = null;
      let bestD = Infinity;
      for (const b of balls) {
        const d = Math.hypot(b.cx - px, b.cy - py);
        if (d < bestD) {
          bestD = d;
          best = b;
        }
      }
      if (best && bestD <= gate) return { t, x: best.cx, y: best.cy, score: best.score };
      // Nothing near the prediction: only jump if a ball is clearly detected.
      const strongest = balls.reduce((a, b) => (b.score > a.score ? b : a));
      return strongest.score >= 0.6 ? { t, x: strongest.cx, y: strongest.cy, score: strongest.score } : null;
    }
    const strongest = balls.reduce((a, b) => (b.score > a.score ? b : a));
    return { t, x: strongest.cx, y: strongest.cy, score: strongest.score };
  }

  private inAboveRimZone(p: { x: number; y: number }): boolean {
    const r = this.cfg.rim;
    return (
      p.y < r.cy - r.halfWidth * 0.3 &&
      p.y > r.cy - r.halfWidth * this.cfg.aboveRimHeight &&
      Math.abs(p.x - r.cx) < r.halfWidth * this.cfg.aboveRimBand
    );
  }

  private step(t: number, ball: BallPoint | null): ShotEvent | null {
    const rim = this.cfg.rim;

    if (!this.armed) {
      if (t < this.cooldownUntil || !ball) return null;
      if (this.inAboveRimZone(ball)) {
        this.armed = { since: t, releaseT: null, shooterFeet: null, shooterScore: 0, pending: null };
        this.findRelease();
      }
      return null;
    }

    const armed = this.armed;

    // Settle window after a crossing: if the ball climbs back above the rim, keep watching.
    if (armed.pending) {
      if (ball && this.inAboveRimZone(ball) && ball.y < rim.cy - rim.halfWidth * 0.8) {
        armed.pending = null;
      } else if (t - armed.pending.t >= this.cfg.settleMs) {
        return this.resolve(armed.pending.made, t);
      } else {
        return null;
      }
    }

    if (ball && this.ball.length >= 2) {
      const prev = this.ball[this.ball.length - 2];
      if (prev.y < rim.cy && ball.y >= rim.cy && ball.t - prev.t < 300) {
        const f = (rim.cy - prev.y) / Math.max(1e-6, ball.y - prev.y);
        const crossX = prev.x + (ball.x - prev.x) * f;
        const made = Math.abs(crossX - rim.cx) <= rim.halfWidth * 0.92;
        // A make has to come down through the ring, not fly past it sideways.
        const steepEnough = Math.abs(ball.x - prev.x) < Math.abs(ball.y - prev.y) * 2.5;
        armed.pending = { t, made: made && steepEnough, crossX };
        return null;
      }
    }

    if (t - armed.since > this.cfg.armTimeoutMs) {
      // Ball left the rim area without a readable crossing (air ball out of frame, track lost).
      const ev = this.resolve(false, t, 'BALL_LOST');
      return ev;
    }
    return null;
  }

  private resolve(made: boolean, t: number, reason?: ShotEvent['reason']): ShotEvent | null {
    const armed = this.armed;
    this.armed = null;
    this.cooldownUntil = t + this.cfg.cooldownMs;
    if (!armed) return null;
    const why: ShotEvent['reason'] = reason ?? (made ? 'THROUGH_RING' : 'OUTSIDE_RING');
    const ballScores = this.ball.filter((b) => b.t >= armed.since - 1000).map((b) => b.score);
    const ballConf = ballScores.length ? ballScores.reduce((a, b) => a + b, 0) / ballScores.length : 0.3;
    let confidence = why === 'BALL_LOST' ? 0.4 : 0.55 + 0.45 * ballConf;
    if (!armed.shooterFeet) confidence *= 0.85;
    return {
      t,
      made,
      shooterFeet: armed.shooterFeet,
      releaseT: armed.releaseT,
      confidence: Math.round(confidence * 100) / 100,
      reason: why,
    };
  }

  /** Walk back through the ball track to the start of the upward flight and find the shooter. */
  private findRelease() {
    const armed = this.armed;
    if (!armed || this.ball.length === 0) return;
    let i = this.ball.length - 1;
    // Going back in time, the ball should be getting lower (y increasing) during the upward flight.
    while (i > 0) {
      const cur = this.ball[i];
      const prev = this.ball[i - 1];
      if (cur.t - prev.t > 250) break;
      if (prev.y + 0.002 < cur.y) break; // earlier point is higher -> before the flight began
      i--;
    }
    const release = this.ball[i];
    armed.releaseT = release.t;

    // People seen closest in time to the release.
    let snap = this.people[0];
    for (const p of this.people) {
      if (Math.abs(p.t - release.t) < Math.abs((snap?.t ?? Infinity) - release.t)) snap = p;
    }
    if (!snap || snap.boxes.length === 0) {
      // Solo mode fallback: the most recent single person in frame.
      const recent = [...this.people].reverse().find((p) => p.boxes.length > 0);
      if (!recent) return;
      snap = recent;
    }
    const shooter = nearestBox(snap.boxes, release);
    if (!shooter) return;
    armed.shooterFeet = { x: shooter.cx, y: shooter.cy + shooter.h / 2 };
    armed.shooterScore = shooter.score;
  }
}

function nearestBox(boxes: Detection[], p: { x: number; y: number }): Detection | null {
  let best: Detection | null = null;
  let bestD = Infinity;
  for (const b of boxes) {
    const d = distanceToBox(b, p);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

/** 0 inside the box, otherwise distance to the nearest edge. */
export function distanceToBox(b: Box, p: { x: number; y: number }): number {
  const dx = Math.max(Math.abs(p.x - b.cx) - b.w / 2, 0);
  const dy = Math.max(Math.abs(p.y - b.cy) - b.h / 2, 0);
  return Math.hypot(dx, dy);
}
