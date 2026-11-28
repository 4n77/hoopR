/** Time-synced overlay geometry: interpolated boxes, skeletons, the floor ring under a player. */
import type { Point } from '../court';
import { apply, type Mat3 } from '../homography';
import type { BallSeries, TrackSeries } from './types';

export interface TrackSample {
  box: [number, number, number, number];
  kp: number[] | null;
  court: Point | null;
  idConf: number;
}

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;

/** Interpolated sample at time t (ms). Null when the player isn't visible then. */
export function sampleAt(tr: TrackSeries, t: number): TrackSample | null {
  const n = tr.box.length / 4;
  const f = ((t - tr.t0) * tr.hz) / 1000;
  if (f < -0.5 || f > n - 0.5) return null;
  let i0 = Math.max(0, Math.min(n - 1, Math.floor(f)));
  let i1 = Math.min(n - 1, i0 + 1);
  let u = Math.max(0, Math.min(1, f - i0));
  const ok = (i: number) => !Number.isNaN(tr.box[i * 4]);
  if (!ok(i0) && !ok(i1)) return null;
  if (!ok(i0)) {
    if (u < 0.5) return null;
    i0 = i1;
    u = 0;
  } else if (!ok(i1)) {
    if (u > 0.5) return null;
    i1 = i0;
    u = 0;
  }
  const box = [0, 1, 2, 3].map((k) => lerp(tr.box[i0 * 4 + k], tr.box[i1 * 4 + k], u)) as TrackSample['box'];
  let kp: number[] | null = null;
  if (tr.kp.length >= (i1 + 1) * 51) {
    kp = new Array(51);
    for (let k = 0; k < 51; k++) kp[k] = lerp(tr.kp[i0 * 51 + k], tr.kp[i1 * 51 + k], u);
  }
  const cx0 = tr.court[i0 * 2];
  const court = Number.isNaN(cx0) ? null : { x: lerp(cx0, tr.court[i1 * 2], u), y: lerp(tr.court[i0 * 2 + 1], tr.court[i1 * 2 + 1], u) };
  return { box, kp, court, idConf: Math.min(tr.idConf[i0] ?? 1, tr.idConf[i1] ?? 1) };
}

export function ballAt(ball: BallSeries | null, t: number): Point | null {
  if (!ball) return null;
  const i = Math.round(((t - ball.t0) * ball.hz) / 1000);
  if (i < 0 || i * 2 >= ball.xy.length) return null;
  const x = ball.xy[i * 2];
  return Number.isNaN(x) ? null : { x, y: ball.xy[i * 2 + 1] };
}

/** Recent ball positions for the trail, oldest first. */
export function ballTrail(ball: BallSeries | null, t: number, ms = 500): Point[] {
  if (!ball) return [];
  const out: Point[] = [];
  const step = 1000 / ball.hz;
  for (let s = t - ms; s <= t; s += step) {
    const p = ballAt(ball, s);
    if (p) out.push(p);
  }
  return out;
}

/**
 * Ring on the floor under a player's feet, like a 2K player indicator.
 * With a court homography the ring is a real 0.55m circle projected into the image, so it sits
 * in perspective on the floor. Without one, an ellipse sized from the player's box.
 */
export function floorRing(sample: TrackSample, courtToImage: Mat3 | null, radiusM = 0.55, segments = 36): Point[] {
  if (courtToImage && sample.court) {
    const pts: Point[] = [];
    for (let i = 0; i < segments; i++) {
      const a = (i / segments) * Math.PI * 2;
      pts.push(apply(courtToImage, { x: sample.court.x + radiusM * Math.cos(a), y: sample.court.y + radiusM * Math.sin(a) }));
    }
    return pts;
  }
  const [cx, cy, w, h] = sample.box;
  const fx = cx;
  const fy = cy + h / 2;
  const rx = w * 0.65;
  const ry = rx * 0.28;
  return Array.from({ length: segments }, (_, i) => {
    const a = (i / segments) * Math.PI * 2;
    return { x: fx + rx * Math.cos(a), y: fy + ry * Math.sin(a) };
  });
}

/** Topmost player box containing the point (smallest box wins when overlapping). */
export function hitTest(samples: { playerId: string; s: TrackSample }[], p: Point): string | null {
  let best: string | null = null;
  let bestArea = Infinity;
  for (const { playerId, s } of samples) {
    const [cx, cy, w, h] = s.box;
    if (Math.abs(p.x - cx) <= w / 2 && Math.abs(p.y - cy) <= h / 2 && w * h < bestArea) {
      best = playerId;
      bestArea = w * h;
    }
  }
  return best;
}
