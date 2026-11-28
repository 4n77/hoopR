/**
 * Court split into 14 shooting zones (rim, 3 close, 5 mid-range, 5 three-point), plus heat ratings.
 * Left / right are from the shooter's view facing the ring (left = negative x).
 */
import { type CourtSpec, type Point, cornerBreakY, distanceToRing, isBeyondArc } from './court';

export type CourtZoneId =
  | 'RIM'
  | 'CLOSE_L'
  | 'CLOSE_C'
  | 'CLOSE_R'
  | 'MID_L'
  | 'MID_LC'
  | 'MID_C'
  | 'MID_RC'
  | 'MID_R'
  | 'THREE_L'
  | 'THREE_LC'
  | 'THREE_C'
  | 'THREE_RC'
  | 'THREE_R';

export type ZoneGroup = 'RIM' | 'CLOSE' | 'MID' | 'THREE';

export const COURT_ZONES: CourtZoneId[] = ['RIM', 'CLOSE_L', 'CLOSE_C', 'CLOSE_R', 'MID_L', 'MID_LC', 'MID_C', 'MID_RC', 'MID_R', 'THREE_L', 'THREE_LC', 'THREE_C', 'THREE_RC', 'THREE_R'];

export const ZONE_NAMES: Record<CourtZoneId, string> = {
  RIM: 'At Rim',
  CLOSE_L: 'Close Left',
  CLOSE_C: 'Close Center',
  CLOSE_R: 'Close Right',
  MID_L: 'Mid-Range Left',
  MID_LC: 'Mid-Range Left-Center',
  MID_C: 'Mid-Range Center',
  MID_RC: 'Mid-Range Right-Center',
  MID_R: 'Mid-Range Right',
  THREE_L: '3PT Left Corner',
  THREE_LC: '3PT Left Wing',
  THREE_C: '3PT Top',
  THREE_RC: '3PT Right Wing',
  THREE_R: '3PT Right Corner',
};

export function zoneGroup(id: CourtZoneId): ZoneGroup {
  if (id === 'RIM') return 'RIM';
  return id.split('_')[0] as ZoneGroup;
}

export const RIM_RADIUS = 1.5;
export const CLOSE_RADIUS = 3.5;

/** Angle in degrees from the ring: 0 = along the baseline to the right, 90 = straight out, range [-90, 270). */
function rawAngle(court: CourtSpec, p: Point): number {
  let a = (Math.atan2(p.y - court.ringY, p.x) * 180) / Math.PI;
  if (a < -90) a += 360;
  return a;
}

const FIVE: [number, number, 'L' | 'LC' | 'C' | 'RC' | 'R'][] = [
  [-90, 30, 'R'],
  [30, 72, 'RC'],
  [72, 108, 'C'],
  [108, 150, 'LC'],
  [150, 270, 'L'],
];
const THREE_WAY: [number, number, 'L' | 'C' | 'R'][] = [
  [-90, 60, 'R'],
  [60, 120, 'C'],
  [120, 270, 'L'],
];

function sector<T extends string>(table: [number, number, T][], a: number): T {
  for (const [, hi, k] of table) if (a < hi) return k;
  return table[table.length - 1][2];
}

export function courtZoneOf(court: CourtSpec, p: Point): CourtZoneId {
  const d = distanceToRing(court, p);
  if (d < RIM_RADIUS) return 'RIM';
  const a = rawAngle(court, p);
  if (isBeyondArc(court, p)) return `THREE_${sector(FIVE, a)}` as CourtZoneId;
  if (d < CLOSE_RADIUS) return `CLOSE_${sector(THREE_WAY, a)}` as CourtZoneId;
  return `MID_${sector(FIVE, a)}` as CourtZoneId;
}

/** Distance along a ray from the ring to the 3pt line. */
function threeLineHit(court: CourtSpec, aDeg: number): number {
  const a = (aDeg * Math.PI) / 180;
  const R = court.threePointRadius;
  if (court.ringY + R * Math.sin(a) >= cornerBreakY(court)) return R;
  const c = Math.abs(Math.cos(a));
  return c < 1e-6 ? Infinity : court.cornerThreeX / c;
}

/** Distance along a ray from the ring to the edge of the drawn half court (baseline, sidelines, depth). */
function boundsHit(court: CourtSpec, aDeg: number, depth: number): number {
  const a = (aDeg * Math.PI) / 180;
  const dx = Math.cos(a);
  const dy = Math.sin(a);
  let r = Infinity;
  if (dx > 1e-9) r = Math.min(r, court.width / 2 / dx);
  if (dx < -1e-9) r = Math.min(r, -court.width / 2 / dx);
  if (dy < -1e-9) r = Math.min(r, -court.ringY / dy);
  if (dy > 1e-9) r = Math.min(r, (depth - court.ringY) / dy);
  return r;
}

function range(id: CourtZoneId): [number, number] {
  if (id === 'RIM') return [-90, 270];
  const side = id.split('_')[1];
  const table = id.startsWith('CLOSE') ? THREE_WAY : FIVE;
  const row = table.find((r) => r[2] === side)!;
  return [row[0], row[1]];
}

/** Polygon (court metres) for drawing a zone, clipped to the visible half court. */
export function zonePolygon(court: CourtSpec, id: CourtZoneId, depth: number, stepDeg = 2): Point[] {
  const [a0, a1] = range(id);
  const group = zoneGroup(id);
  const inner = (a: number) => (group === 'RIM' ? 0 : group === 'CLOSE' ? RIM_RADIUS : group === 'MID' ? CLOSE_RADIUS : threeLineHit(court, a));
  const outer = (a: number) => (group === 'RIM' ? RIM_RADIUS : group === 'CLOSE' ? CLOSE_RADIUS : group === 'MID' ? threeLineHit(court, a) : Infinity);
  const at = (a: number, r: number): Point => {
    const rr = Math.min(r, boundsHit(court, a, depth));
    const rad = (a * Math.PI) / 180;
    return { x: rr * Math.cos(rad), y: court.ringY + rr * Math.sin(rad) };
  };
  const angles: number[] = [];
  for (let a = a0; a < a1; a += stepDeg) angles.push(a);
  angles.push(a1);
  const outerPts = angles.map((a) => at(a, outer(a)));
  const innerPts = angles
    .slice()
    .reverse()
    .map((a) => at(a, inner(a)));
  return [...outerPts, ...innerPts];
}

/** Area centroid of a polygon (for placing labels). */
export function centroid(poly: Point[]): Point {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    const cross = p.x * q.y - q.x * p.y;
    a += cross;
    cx += (p.x + q.x) * cross;
    cy += (p.y + q.y) * cross;
  }
  if (Math.abs(a) < 1e-9) {
    return { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
  }
  return { x: cx / (3 * a), y: cy / (3 * a) };
}

export type Heat = 'NONE' | 'COLD' | 'NEUTRAL' | 'HOT' | 'LETHAL';

/** Typical make rates by zone group; heat is relative to these so a 40% three reads hotter than a 40% layup. */
export const BASELINE: Record<ZoneGroup, number> = { RIM: 0.6, CLOSE: 0.48, MID: 0.42, THREE: 0.36 };
export const HEAT_MIN_ATTEMPTS = 3;

export function heatFor(group: ZoneGroup, made: number, attempts: number): Heat {
  if (attempts < HEAT_MIN_ATTEMPTS) return 'NONE';
  const diff = made / attempts - BASELINE[group];
  if (diff < -0.08) return 'COLD';
  if (diff < 0.08) return 'NEUTRAL';
  if (diff < 0.2) return 'HOT';
  return 'LETHAL';
}

export interface ZoneStat {
  id: CourtZoneId;
  name: string;
  made: number;
  attempts: number;
  pct: number | null;
  heat: Heat;
}

export function zoneStats(court: CourtSpec, shots: { x: number; y: number; made: boolean }[]): ZoneStat[] {
  const acc = new Map<CourtZoneId, { made: number; attempts: number }>();
  for (const s of shots) {
    const id = courtZoneOf(court, s);
    const z = acc.get(id) ?? { made: 0, attempts: 0 };
    z.attempts++;
    if (s.made) z.made++;
    acc.set(id, z);
  }
  return COURT_ZONES.map((id) => {
    const z = acc.get(id) ?? { made: 0, attempts: 0 };
    return { id, name: ZONE_NAMES[id], ...z, pct: z.attempts ? z.made / z.attempts : null, heat: heatFor(zoneGroup(id), z.made, z.attempts) };
  });
}
