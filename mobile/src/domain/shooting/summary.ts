/**
 * Session summary maths (sections 6.5 / 6.6). Everything is derived from the shot list,
 * so an edited shot changes every number on the next render.
 */
import { type CourtSpec, type Point, distanceToRing } from '../court';
import { apply, type Mat3 } from '../homography';
import {
  ANGLE_ZONES,
  ANGLE_ZONE_LABELS,
  type AngleZone,
  DISTANCE_ZONES,
  DISTANCE_ZONE_LABELS,
  type DistanceZone,
  angleZone,
  distanceZone,
} from '../zones';
import type { ShootingSession, Shot, ShotLocation } from './types';

export function locateShot(court: CourtSpec, courtPoint: Point): ShotLocation {
  return {
    courtX: courtPoint.x,
    courtY: courtPoint.y,
    distanceM: Math.round(distanceToRing(court, courtPoint) * 10) / 10,
    zone: distanceZone(court, courtPoint),
    angleZone: angleZone(court, courtPoint),
  };
}

export function locateFromImage(court: CourtSpec, imageToCourt: Mat3, imagePoint: Point): ShotLocation {
  return locateShot(court, apply(imageToCourt, imagePoint));
}

export interface SplitRow<K extends string> {
  key: K;
  label: string;
  made: number;
  attempts: number;
  pct: number | null;
}

function split<K extends string>(shots: Shot[], keys: K[], labels: Record<K, string>, keyOf: (s: Shot) => K | null): SplitRow<K>[] {
  return keys.map((key) => {
    const inKey = shots.filter((s) => keyOf(s) === key);
    const made = inKey.filter((s) => s.made).length;
    return { key, label: labels[key], made, attempts: inKey.length, pct: inKey.length ? made / inKey.length : null };
  });
}

export function byDistanceZone(shots: Shot[]): SplitRow<DistanceZone>[] {
  return split(shots, DISTANCE_ZONES, DISTANCE_ZONE_LABELS, (s) => s.location?.zone ?? null);
}

export function byAngleZone(shots: Shot[]): SplitRow<AngleZone>[] {
  return split(shots, ANGLE_ZONES, ANGLE_ZONE_LABELS, (s) => s.location?.angleZone ?? null);
}

export function longestStreak(shots: Pick<Shot, 'made'>[]): number {
  let best = 0;
  let run = 0;
  for (const s of shots) {
    run = s.made ? run + 1 : 0;
    best = Math.max(best, run);
  }
  return best;
}

/** Positive = current make streak, negative = current miss streak. */
export function currentStreak(shots: Pick<Shot, 'made'>[]): number {
  if (shots.length === 0) return 0;
  const last = shots[shots.length - 1].made;
  let n = 0;
  for (let i = shots.length - 1; i >= 0 && shots[i].made === last; i--) n++;
  return last ? n : -n;
}

export function sessionString(shots: Pick<Shot, 'made'>[]): string {
  return shots.map((s) => (s.made ? 'O' : 'X')).join(' ');
}

export interface HotCold {
  label: string;
  made: number;
  attempts: number;
  pct: number;
}

export const HOT_COLD_MIN_ATTEMPTS = 5;

/** Best and worst zone with at least 5 attempts, across distance and angle zones. */
export function hotAndCold(shots: Shot[], minAttempts = HOT_COLD_MIN_ATTEMPTS): { hot: HotCold | null; cold: HotCold | null } {
  const rows: HotCold[] = [];
  for (const r of [...byDistanceZone(shots), ...byAngleZone(shots)]) {
    if (r.attempts >= minAttempts && r.pct != null) rows.push({ label: r.label, made: r.made, attempts: r.attempts, pct: r.pct });
  }
  if (rows.length === 0) return { hot: null, cold: null };
  const sorted = [...rows].sort((a, b) => b.pct - a.pct || b.attempts - a.attempts);
  const hot = sorted[0];
  const coldRow = sorted[sorted.length - 1];
  const cold = sorted.length > 1 && coldRow.pct < hot.pct ? coldRow : null;
  return { hot, cold };
}

export interface SessionSummary {
  made: number;
  attempts: number;
  pct: number | null;
  longestMakeM: number | null;
  avgDistanceM: number | null;
  longestStreak: number;
  string: string;
  zones: SplitRow<DistanceZone>[];
  angles: SplitRow<AngleZone>[];
  hot: HotCold | null;
  cold: HotCold | null;
  threes: { made: number; attempts: number };
}

export function summarise(shots: Shot[]): SessionSummary {
  const ordered = [...shots].sort((a, b) => a.seq - b.seq);
  const made = ordered.filter((s) => s.made).length;
  const located = ordered.filter((s) => s.location);
  const makeDistances = located.filter((s) => s.made).map((s) => s.location!.distanceM);
  const threes = located.filter((s) => s.location!.zone === 'THREE');
  const { hot, cold } = hotAndCold(ordered);
  return {
    made,
    attempts: ordered.length,
    pct: ordered.length ? made / ordered.length : null,
    longestMakeM: makeDistances.length ? Math.max(...makeDistances) : null,
    avgDistanceM: located.length ? located.reduce((s, x) => s + x.location!.distanceM, 0) / located.length : null,
    longestStreak: longestStreak(ordered),
    string: sessionString(ordered),
    zones: byDistanceZone(ordered),
    angles: byAngleZone(ordered),
    hot,
    cold,
    threes: { made: threes.filter((s) => s.made).length, attempts: threes.length },
  };
}

export interface PersonalBests {
  bestPct: { sessionId: string; pct: number; made: number; attempts: number } | null;
  mostMakes: { sessionId: string; made: number } | null;
  longestStreak: { sessionId: string; streak: number } | null;
  bestThree: { sessionId: string; pct: number; made: number; attempts: number } | null;
}

export const BEST_PCT_MIN_ATTEMPTS = 20;
export const BEST_THREE_MIN_ATTEMPTS = 10;

export function personalBests(sessions: { session: ShootingSession; shots: Shot[] }[]): PersonalBests {
  const bests: PersonalBests = { bestPct: null, mostMakes: null, longestStreak: null, bestThree: null };
  for (const { session, shots } of sessions) {
    const sum = summarise(shots);
    if (sum.attempts >= BEST_PCT_MIN_ATTEMPTS && sum.pct != null && (!bests.bestPct || sum.pct > bests.bestPct.pct)) {
      bests.bestPct = { sessionId: session.id, pct: sum.pct, made: sum.made, attempts: sum.attempts };
    }
    if (sum.made > 0 && (!bests.mostMakes || sum.made > bests.mostMakes.made)) {
      bests.mostMakes = { sessionId: session.id, made: sum.made };
    }
    if (sum.longestStreak > 0 && (!bests.longestStreak || sum.longestStreak > bests.longestStreak.streak)) {
      bests.longestStreak = { sessionId: session.id, streak: sum.longestStreak };
    }
    const t = sum.threes;
    if (t.attempts >= BEST_THREE_MIN_ATTEMPTS) {
      const p = t.made / t.attempts;
      if (!bests.bestThree || p > bests.bestThree.pct) {
        bests.bestThree = { sessionId: session.id, pct: p, made: t.made, attempts: t.attempts };
      }
    }
  }
  return bests;
}

export interface TrendPoint {
  sessionId: string;
  date: number;
  pct: number;
  attempts: number;
}

/** Overall % per session (oldest first), optionally restricted to one distance zone. */
export function trend(sessions: { session: ShootingSession; shots: Shot[] }[], zone?: DistanceZone): TrendPoint[] {
  return sessions
    .map(({ session, shots }) => {
      const pool = zone ? shots.filter((s) => s.location?.zone === zone) : shots;
      const made = pool.filter((s) => s.made).length;
      return { sessionId: session.id, date: session.startedAt, attempts: pool.length, pct: pool.length ? made / pool.length : NaN };
    })
    .filter((p) => p.attempts > 0)
    .sort((a, b) => a.date - b.date);
}
