/**
 * Decoding for a YOLOv8/v11-style detector exported to TFLite.
 *
 * Expected output tensor: float32 [1, 4 + C, N] (channels-first, the Ultralytics default)
 * or [1, N, 4 + C] (set `layout: 'NC'`). Box values are cx, cy, w, h, either normalised (0..1,
 * the Ultralytics TFLite default: boxScale = 1) or in input pixels (boxScale = input size).
 * Class order is given by `classes`.
 *
 * These functions are marked as worklets so they can run on the camera thread.
 */
import type { Detection, DetectionClass } from './types';

export interface YoloSpec {
  classes: DetectionClass[];
  numBoxes: number;
  layout: 'CN' | 'NC';
  /** Square model input size in pixels. */
  inputSize: number;
  /** Box coords are divided by this: 1 if the model outputs normalised boxes, inputSize if pixels. */
  boxScale: number;
  scoreThreshold: number;
  iouThreshold: number;
  maxDetections: number;
}

export const RUNBACK_DETECTOR_SPEC: YoloSpec = {
  classes: ['ball', 'rim', 'person'],
  numBoxes: 2100, // 320x320 input: 40*40 + 20*20 + 10*10
  layout: 'CN',
  inputSize: 320,
  boxScale: 1,
  scoreThreshold: 0.25,
  iouThreshold: 0.45,
  maxDetections: 30,
};

export function iou(a: Detection, b: Detection): number {
  'worklet';
  const ax1 = a.cx - a.w / 2;
  const ay1 = a.cy - a.h / 2;
  const ax2 = a.cx + a.w / 2;
  const ay2 = a.cy + a.h / 2;
  const bx1 = b.cx - b.w / 2;
  const by1 = b.cy - b.h / 2;
  const bx2 = b.cx + b.w / 2;
  const by2 = b.cy + b.h / 2;
  const iw = Math.max(0, Math.min(ax2, bx2) - Math.max(ax1, bx1));
  const ih = Math.max(0, Math.min(ay2, by2) - Math.max(ay1, by1));
  const inter = iw * ih;
  const union = a.w * a.h + b.w * b.h - inter;
  return union > 0 ? inter / union : 0;
}

/** Class-aware non-max suppression. */
export function nms(dets: Detection[], iouThreshold: number, maxDetections: number): Detection[] {
  'worklet';
  const sorted = dets.slice().sort((a, b) => b.score - a.score);
  const keep: Detection[] = [];
  for (let i = 0; i < sorted.length && keep.length < maxDetections; i++) {
    const d = sorted[i];
    let suppressed = false;
    for (let j = 0; j < keep.length; j++) {
      if (keep[j].cls === d.cls && iou(keep[j], d) > iouThreshold) {
        suppressed = true;
        break;
      }
    }
    if (!suppressed) keep.push(d);
  }
  return keep;
}

/**
 * @param out raw output tensor
 * @param spec model spec
 * @param letterbox mapping from model input space back to the frame (scale and padding, normalised)
 */
export function decodeYolo(
  out: Float32Array,
  spec: YoloSpec,
  letterbox: { scaleX: number; scaleY: number; padX: number; padY: number } = { scaleX: 1, scaleY: 1, padX: 0, padY: 0 },
): Detection[] {
  'worklet';
  const C = spec.classes.length;
  const N = spec.numBoxes;
  const stride = 4 + C;
  const at = (box: number, ch: number) => (spec.layout === 'CN' ? out[ch * N + box] : out[box * stride + ch]);
  const dets: Detection[] = [];
  for (let i = 0; i < N; i++) {
    let bestC = 0;
    let bestS = 0;
    for (let c = 0; c < C; c++) {
      const s = at(i, 4 + c);
      if (s > bestS) {
        bestS = s;
        bestC = c;
      }
    }
    if (bestS < spec.scoreThreshold) continue;
    const cx = at(i, 0) / spec.boxScale;
    const cy = at(i, 1) / spec.boxScale;
    const w = at(i, 2) / spec.boxScale;
    const h = at(i, 3) / spec.boxScale;
    dets.push({
      cls: spec.classes[bestC],
      score: bestS,
      cx: (cx - letterbox.padX) / letterbox.scaleX,
      cy: (cy - letterbox.padY) / letterbox.scaleY,
      w: w / letterbox.scaleX,
      h: h / letterbox.scaleY,
    });
  }
  return nms(dets, spec.iouThreshold, spec.maxDetections);
}

/** Letterbox parameters for fitting a frame of (fw, fh) into a square model input. */
export function letterboxFor(fw: number, fh: number) {
  'worklet';
  // In normalised model space: content occupies scale (fw/max, fh/max), centred.
  const max = Math.max(fw, fh);
  const scaleX = fw / max;
  const scaleY = fh / max;
  return { scaleX, scaleY, padX: (1 - scaleX) / 2, padY: (1 - scaleY) / 2 };
}
