import { type CourtSpec, type Point, distanceToRing, isBeyondArc } from './court';

export type DistanceZone = 'AT_RIM' | 'SHORT' | 'MID' | 'LONG_MID' | 'THREE';
export type AngleZone = 'LEFT_CORNER' | 'LEFT_WING' | 'CENTRE' | 'RIGHT_WING' | 'RIGHT_CORNER';

export const DISTANCE_ZONES: DistanceZone[] = ['AT_RIM', 'SHORT', 'MID', 'LONG_MID', 'THREE'];
export const ANGLE_ZONES: AngleZone[] = ['LEFT_CORNER', 'LEFT_WING', 'CENTRE', 'RIGHT_WING', 'RIGHT_CORNER'];

export const DISTANCE_ZONE_LABELS: Record<DistanceZone, string> = {
  AT_RIM: 'AT RIM',
  SHORT: 'SHORT',
  MID: 'MID',
  LONG_MID: 'LONG MID',
  THREE: 'THREE',
};

export const ANGLE_ZONE_LABELS: Record<AngleZone, string> = {
  LEFT_CORNER: 'LEFT CORNER',
  LEFT_WING: 'LEFT WING',
  CENTRE: 'CENTRE',
  RIGHT_WING: 'RIGHT WING',
  RIGHT_CORNER: 'RIGHT CORNER',
};

/** Distance zone boundaries in metres (section 6.4). THREE starts at the court's arc. */
export const ZONE_LIMITS = { AT_RIM: 1.5, SHORT: 3, MID: 4.5 } as const;

export function distanceZone(court: CourtSpec, p: Point): DistanceZone {
  const d = distanceToRing(court, p);
  if (isBeyondArc(court, p)) return 'THREE';
  if (d < ZONE_LIMITS.AT_RIM) return 'AT_RIM';
  if (d < ZONE_LIMITS.SHORT) return 'SHORT';
  if (d < ZONE_LIMITS.MID) return 'MID';
  return 'LONG_MID';
}

/**
 * Angle around the ring in degrees: 0 = along the baseline to the shooter's right,
 * 90 = straight out (centre), 180 = along the baseline to the shooter's left.
 * Points behind the ring are clamped to the nearest corner.
 */
export function angleFromRing(court: CourtSpec, p: Point): number {
  const deg = (Math.atan2(p.y - court.ringY, p.x) * 180) / Math.PI;
  if (deg < -90) return 180;
  if (deg < 0) return 0;
  return deg;
}

export function angleZone(court: CourtSpec, p: Point): AngleZone {
  const a = angleFromRing(court, p);
  if (a < 30) return 'RIGHT_CORNER';
  if (a < 72) return 'RIGHT_WING';
  if (a <= 108) return 'CENTRE';
  if (a <= 150) return 'LEFT_WING';
  return 'LEFT_CORNER';
}

/** A spot at a given angle (degrees, see angleFromRing) and distance from the ring. */
export function spotAt(court: CourtSpec, angleDeg: number, distanceM: number): Point {
  const r = (angleDeg * Math.PI) / 180;
  return { x: distanceM * Math.cos(r), y: court.ringY + distanceM * Math.sin(r) };
}
