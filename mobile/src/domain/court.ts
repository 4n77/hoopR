/**
 * Court geometry.
 *
 * Coordinate system (metres), half court:
 *   origin = centre of the baseline
 *   +x     = the shooter's RIGHT when facing the ring
 *   +y     = out from the baseline into the court
 *
 * Shot charts draw the baseline at the top of the screen, so +x is screen-right
 * and +y is screen-down. That matches the view from behind a shooter facing the ring.
 */

export type CourtStandard = 'FIBA' | 'NBA' | 'CUSTOM';

export interface CourtSpec {
  standard: CourtStandard;
  /** Full court width (sideline to sideline). */
  width: number;
  /** Baseline to half-way line. */
  halfLength: number;
  /** Distance from baseline to ring centre. */
  ringY: number;
  /** Radius of the 3pt arc measured from ring centre. */
  threePointRadius: number;
  /** |x| of the straight corner-three lines. */
  cornerThreeX: number;
  laneWidth: number;
  /** Distance from baseline to the free throw line. */
  freeThrowY: number;
  freeThrowCircleRadius: number;
  restrictedRadius: number;
  backboardY: number;
  backboardWidth: number;
  ringDiameter: number;
}

export const FIBA: CourtSpec = {
  standard: 'FIBA',
  width: 15,
  halfLength: 14,
  ringY: 1.575,
  threePointRadius: 6.75,
  cornerThreeX: 6.6,
  laneWidth: 4.9,
  freeThrowY: 5.8,
  freeThrowCircleRadius: 1.8,
  restrictedRadius: 1.25,
  backboardY: 1.2,
  backboardWidth: 1.8,
  ringDiameter: 0.45,
};

const FT = 0.3048;

export const NBA: CourtSpec = {
  standard: 'NBA',
  width: 50 * FT,
  halfLength: 47 * FT,
  ringY: 5.25 * FT,
  threePointRadius: 23.75 * FT,
  cornerThreeX: 22 * FT,
  laneWidth: 16 * FT,
  freeThrowY: 19 * FT,
  freeThrowCircleRadius: 6 * FT,
  restrictedRadius: 4 * FT,
  backboardY: 4 * FT,
  backboardWidth: 6 * FT,
  ringDiameter: 18 * 0.0254,
};

export function courtFor(standard: CourtStandard, custom?: Partial<CourtSpec>): CourtSpec {
  if (standard === 'NBA') return NBA;
  if (standard === 'CUSTOM') return { ...FIBA, ...custom, standard: 'CUSTOM' };
  return FIBA;
}

export interface Point {
  x: number;
  y: number;
}

export function ringCentre(court: CourtSpec): Point {
  return { x: 0, y: court.ringY };
}

export function distanceToRing(court: CourtSpec, p: Point): number {
  return Math.hypot(p.x, p.y - court.ringY);
}

/** y where the straight corner line meets the arc. */
export function cornerBreakY(court: CourtSpec): number {
  const r = court.threePointRadius;
  const cx = court.cornerThreeX;
  return court.ringY + Math.sqrt(Math.max(0, r * r - cx * cx));
}

/** True when the point is behind (outside) the 3pt line. */
export function isBeyondArc(court: CourtSpec, p: Point): boolean {
  if (p.y <= cornerBreakY(court)) {
    return Math.abs(p.x) >= court.cornerThreeX;
  }
  return distanceToRing(court, p) >= court.threePointRadius;
}

/** Points along the 3pt line from left corner to right corner (for drawing / overlays). */
export function threePointLine(court: CourtSpec, segments = 48): Point[] {
  const breakY = cornerBreakY(court);
  const cx = court.cornerThreeX;
  const r = court.threePointRadius;
  const startAngle = Math.atan2(breakY - court.ringY, -cx); // left side
  const endAngle = Math.atan2(breakY - court.ringY, cx); // right side
  const pts: Point[] = [{ x: -cx, y: 0 }];
  for (let i = 0; i <= segments; i++) {
    const a = startAngle + ((endAngle - startAngle) * i) / segments;
    pts.push({ x: r * Math.cos(a), y: court.ringY + r * Math.sin(a) });
  }
  pts.push({ x: cx, y: 0 });
  return pts;
}

/** Named reference points the user can tap during calibration. */
export type CourtLandmark =
  | 'BASELINE_LEFT_CORNER'
  | 'BASELINE_RIGHT_CORNER'
  | 'LANE_LEFT_BASELINE'
  | 'LANE_RIGHT_BASELINE'
  | 'FT_LINE_LEFT'
  | 'FT_LINE_RIGHT'
  | 'TOP_OF_KEY'
  | 'CORNER_THREE_LEFT'
  | 'CORNER_THREE_RIGHT';

export const LANDMARK_LABELS: Record<CourtLandmark, string> = {
  BASELINE_LEFT_CORNER: 'LEFT BASELINE CORNER',
  BASELINE_RIGHT_CORNER: 'RIGHT BASELINE CORNER',
  LANE_LEFT_BASELINE: 'LANE · LEFT BASELINE',
  LANE_RIGHT_BASELINE: 'LANE · RIGHT BASELINE',
  FT_LINE_LEFT: 'FREE THROW LINE · LEFT END',
  FT_LINE_RIGHT: 'FREE THROW LINE · RIGHT END',
  TOP_OF_KEY: 'TOP OF THE ARC',
  CORNER_THREE_LEFT: '3PT LINE · LEFT CORNER',
  CORNER_THREE_RIGHT: '3PT LINE · RIGHT CORNER',
};

export function landmarkPosition(court: CourtSpec, lm: CourtLandmark): Point {
  const halfW = court.width / 2;
  const halfLane = court.laneWidth / 2;
  switch (lm) {
    case 'BASELINE_LEFT_CORNER':
      return { x: -halfW, y: 0 };
    case 'BASELINE_RIGHT_CORNER':
      return { x: halfW, y: 0 };
    case 'LANE_LEFT_BASELINE':
      return { x: -halfLane, y: 0 };
    case 'LANE_RIGHT_BASELINE':
      return { x: halfLane, y: 0 };
    case 'FT_LINE_LEFT':
      return { x: -halfLane, y: court.freeThrowY };
    case 'FT_LINE_RIGHT':
      return { x: halfLane, y: court.freeThrowY };
    case 'TOP_OF_KEY':
      return { x: 0, y: court.ringY + court.threePointRadius };
    case 'CORNER_THREE_LEFT':
      return { x: -court.cornerThreeX, y: 0 };
    case 'CORNER_THREE_RIGHT':
      return { x: court.cornerThreeX, y: 0 };
  }
}
