import { ShotTracker } from '../shooting/tracker';
import { decodeYolo, nms, RUNBACK_DETECTOR_SPEC } from '../../vision/yolo';
import type { Detection } from '../../vision/types';

const rim = { cx: 0.5, cy: 0.3, halfWidth: 0.02 };
const shooter: Detection = { cls: 'person', score: 0.9, cx: 0.3, cy: 0.7, w: 0.06, h: 0.25 };

/**
 * Simulate a ballistic flight (y down) from release (x0, y0) that peaks at apexY and
 * crosses the rim plane (y = rim.cy) on the way down at x = crossX, then keeps falling.
 */
function flight(x0: number, y0: number, crossX: number, apexY = 0.15, frames = 40, after = 10) {
  const r = Math.sqrt((rim.cy - apexY) / (y0 - apexY));
  const tp = frames / (1 + r);
  const a = (y0 - apexY) / (tp * tp);
  const vx = (crossX - x0) / frames;
  return Array.from({ length: frames + after + 1 }, (_, i) => ({ x: x0 + vx * i, y: a * (i - tp) ** 2 + apexY }));
}

function run(tracker: ShotTracker, pts: { x: number; y: number }[], t0 = 0, tail = 40) {
  const events = [];
  let t = t0;
  // ball in hands for a few frames
  for (let i = 0; i < 5; i++) {
    events.push(...tracker.push({ t, detections: [shooter, { cls: 'ball', score: 0.8, cx: pts[0].x, cy: pts[0].y, w: 0.02, h: 0.02 }] }));
    t += 33;
  }
  for (const p of pts) {
    events.push(...tracker.push({ t, detections: [shooter, { cls: 'ball', score: 0.8, cx: p.x, cy: p.y, w: 0.02, h: 0.02 }] }));
    t += 33;
  }
  // nothing for a while so pending results settle
  for (let i = 0; i < tail; i++) {
    events.push(...tracker.push({ t, detections: [shooter] }));
    t += 33;
  }
  return { events, t };
}

describe('ShotTracker', () => {
  it('detects a make through the ring and places the shooter', () => {
    const tr = new ShotTracker({ rim });
    // ends straight below the rim centre
    const { events } = run(tr, flight(0.3, 0.6, 0.505));
    expect(events).toHaveLength(1);
    expect(events[0].made).toBe(true);
    expect(events[0].reason).toBe('THROUGH_RING');
    expect(events[0].shooterFeet).toEqual({ x: 0.3, y: 0.7 + 0.125 });
    expect(events[0].confidence).toBeGreaterThan(0.7);
  });

  it('detects a miss that comes down outside the ring', () => {
    const tr = new ShotTracker({ rim });
    const { events } = run(tr, flight(0.3, 0.6, 0.535));
    expect(events).toHaveLength(1);
    expect(events[0].made).toBe(false);
    expect(events[0].reason).toBe('OUTSIDE_RING');
  });

  it('handles two shots in a row with cooldown', () => {
    const tr = new ShotTracker({ rim });
    const a = run(tr, flight(0.3, 0.6, 0.5));
    const b = run(tr, flight(0.3, 0.6, 0.47), a.t + 500);
    expect([...a.events, ...b.events].map((e) => e.made)).toEqual([true, false]);
  });

  it('flags a lost ball as a low-confidence miss rather than inventing a make', () => {
    const tr = new ShotTracker({ rim });
    // track lost just after the apex: ball never seen crossing the rim plane
    const { events } = run(tr, flight(0.3, 0.6, 0.5).slice(0, 30), 0, 100);
    expect(events).toHaveLength(1);
    expect(events[0].made).toBe(false);
    expect(events[0].reason).toBe('BALL_LOST');
    expect(events[0].confidence).toBeLessThan(0.7);
  });

  it('ignores a ball that never goes above the rim (dribbling)', () => {
    const tr = new ShotTracker({ rim });
    const pts = Array.from({ length: 60 }, (_, i) => ({ x: 0.3, y: 0.7 + 0.1 * Math.sin(i / 3) }));
    expect(run(tr, pts).events).toHaveLength(0);
  });
});

describe('YOLO decode', () => {
  it('decodes channel-first output and applies NMS', () => {
    const spec = { ...RUNBACK_DETECTOR_SPEC, numBoxes: 3, inputSize: 320, boxScale: 320 };
    const C = 3;
    const out = new Float32Array((4 + C) * 3);
    const set = (box: number, vals: number[]) => vals.forEach((v, ch) => (out[ch * 3 + box] = v));
    set(0, [160, 160, 32, 32, 0.9, 0.0, 0.0]); // ball
    set(1, [162, 160, 32, 32, 0.8, 0.0, 0.0]); // duplicate ball -> suppressed
    set(2, [100, 200, 40, 120, 0.0, 0.0, 0.7]); // person
    const dets = decodeYolo(out, spec);
    expect(dets).toHaveLength(2);
    expect(dets[0]).toMatchObject({ cls: 'ball', score: expect.closeTo(0.9, 5), cx: 0.5, cy: 0.5 });
    expect(dets[1].cls).toBe('person');
  });

  it('nms keeps overlapping boxes of different classes', () => {
    const a: Detection = { cls: 'ball', score: 0.9, cx: 0.5, cy: 0.5, w: 0.1, h: 0.1 };
    const b: Detection = { ...a, cls: 'rim', score: 0.8 };
    expect(nms([a, b], 0.5, 10)).toHaveLength(2);
  });
});

describe('letterbox preprocessing', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { letterboxInto } = require('../../vision/preprocess');
  it('fits a wide BGRA frame into a square input with grey padding and RGB order', () => {
    const w = 4, h = 2, bpr = w * 4;
    const src = new Uint8Array(bpr * h);
    for (let i = 0; i < w * h; i++) src.set([10, 20, 30, 255], i * 4); // B G R A
    const { input, info } = letterboxInto(src, w, h, bpr, true, 4, false);
    const out = new Uint8Array(input);
    expect(info).toEqual({ scaleX: 1, scaleY: 0.5, padX: 0, padY: 0.25 });
    expect(Array.from(out.slice(0, 3))).toEqual([114, 114, 114]); // padding row
    expect(Array.from(out.slice(4 * 3, 4 * 3 + 3))).toEqual([30, 20, 10]); // first content pixel, RGB
  });
});
