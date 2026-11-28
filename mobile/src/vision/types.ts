/** Detector output, in normalised image coordinates of the upright frame (0..1). */
export type DetectionClass = 'ball' | 'rim' | 'person';

export interface Box {
  /** centre x */
  cx: number;
  /** centre y */
  cy: number;
  w: number;
  h: number;
}

export interface Detection extends Box {
  cls: DetectionClass;
  score: number;
}

export interface FrameDetections {
  /** ms, monotonic */
  t: number;
  detections: Detection[];
}
