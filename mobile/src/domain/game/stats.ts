/** Box score from game events, at any point in the video (so the HUD counts up as it plays). */
import { counts, type GameBundle, type GameEvent, type ScoringRule, type TeamId, type TrackSeries } from './types';

export interface PlayerLine {
  playerId: string;
  team: TeamId;
  pts: number;
  fgm: number;
  fga: number;
  fgPct: number | null;
  /** Inside-the-arc makes / attempts (2s, or 1s under 1s-and-2s scoring). */
  inM: number;
  inA: number;
  inPct: number | null;
  /** Behind-the-arc makes / attempts (3s, or 2s under 1s-and-2s scoring). */
  outM: number;
  outA: number;
  outPct: number | null;
  reb: number;
  oreb: number;
  dreb: number;
  ast: number;
  stl: number;
  blk: number;
  tov: number;
  plusMinus: number;
  onCourtMs: number;
  efg: number | null;
  gameScore: number;
}

export interface BoxScore {
  lines: PlayerLine[];
  score: Record<TeamId, number>;
  /** Low-confidence events not yet counted (up to the given time). */
  pendingReview: number;
}

export function shotLabels(rule: ScoringRule): { inside: string; outside: string } {
  return rule === 'ONES_TWOS' ? { inside: '1PT', outside: '2PT' } : { inside: '2PT', outside: '3PT' };
}

const ratio = (a: number, b: number) => (b > 0 ? a / b : null);

/** True if the track has a visible sample within `windowMs` of t. */
export function presentAt(tr: TrackSeries, t: number, windowMs = 1500): boolean {
  const n = tr.box.length / 4;
  const center = Math.round(((t - tr.t0) * tr.hz) / 1000);
  const span = Math.ceil((windowMs * tr.hz) / 1000);
  for (let i = Math.max(0, center - span); i <= Math.min(n - 1, center + span); i++) {
    if (!Number.isNaN(tr.box[i * 4])) return true;
  }
  return false;
}

function visibleMs(tr: TrackSeries, upTo: number): number {
  const n = tr.box.length / 4;
  let c = 0;
  for (let i = 0; i < n; i++) {
    if (tr.t0 + (i * 1000) / tr.hz > upTo) break;
    if (!Number.isNaN(tr.box[i * 4])) c++;
  }
  return (c * 1000) / tr.hz;
}

export function boxScore(game: GameBundle, upTo = Infinity): BoxScore {
  const lines = new Map<string, PlayerLine>();
  for (const p of game.players) {
    lines.set(p.id, {
      playerId: p.id,
      team: p.team,
      pts: 0,
      fgm: 0,
      fga: 0,
      fgPct: null,
      inM: 0,
      inA: 0,
      inPct: null,
      outM: 0,
      outA: 0,
      outPct: null,
      reb: 0,
      oreb: 0,
      dreb: 0,
      ast: 0,
      stl: 0,
      blk: 0,
      tov: 0,
      plusMinus: 0,
      onCourtMs: 0,
      efg: null,
      gameScore: 0,
    });
  }
  const score: Record<TeamId, number> = { A: 0, B: 0 };
  let pending = 0;
  const tracksByPlayer = new Map<string, TrackSeries[]>();
  for (const tr of game.tracks) tracksByPlayer.set(tr.playerId, [...(tracksByPlayer.get(tr.playerId) ?? []), tr]);

  const events = [...game.events].filter((e) => e.t <= upTo).sort((a, b) => a.t - b.t);
  for (const e of events) {
    if (!counts(e)) {
      pending++;
      continue;
    }
    const l = lines.get(e.playerId);
    if (!l) continue;
    switch (e.type) {
      case 'SHOT': {
        l.fga++;
        if (e.beyondArc) l.outA++;
        else l.inA++;
        if (e.made) {
          const pts = e.points ?? 0;
          l.fgm++;
          l.pts += pts;
          if (e.beyondArc) l.outM++;
          else l.inM++;
          score[e.team] += pts;
          for (const [pid, trs] of tracksByPlayer) {
            const pl = lines.get(pid);
            if (!pl || !trs.some((tr) => presentAt(tr, e.t))) continue;
            pl.plusMinus += pl.team === e.team ? pts : -pts;
          }
        }
        break;
      }
      case 'REBOUND':
        l.reb++;
        if (e.offensive) l.oreb++;
        else l.dreb++;
        break;
      case 'ASSIST':
        l.ast++;
        break;
      case 'STEAL':
        l.stl++;
        break;
      case 'BLOCK':
        l.blk++;
        break;
      case 'TURNOVER':
        l.tov++;
        break;
    }
  }

  for (const l of lines.values()) {
    l.fgPct = ratio(l.fgm, l.fga);
    l.inPct = ratio(l.inM, l.inA);
    l.outPct = ratio(l.outM, l.outA);
    l.efg = l.fga ? (l.fgm + 0.5 * l.outM) / l.fga : null;
    l.gameScore = Math.round((l.pts + 0.4 * l.fgm - 0.7 * l.fga + 0.7 * l.oreb + 0.3 * l.dreb + l.stl + 0.7 * l.ast + 0.7 * l.blk - l.tov) * 10) / 10;
    l.onCourtMs = (tracksByPlayer.get(l.playerId) ?? []).reduce((s, tr) => s + visibleMs(tr, upTo), 0);
  }
  return { lines: [...lines.values()], score, pendingReview: pending };
}

/** Running score after every counted made shot. */
export function scoreTimeline(game: GameBundle): { t: number; A: number; B: number }[] {
  const out: { t: number; A: number; B: number }[] = [{ t: 0, A: 0, B: 0 }];
  const cur = { A: 0, B: 0 };
  for (const e of [...game.events].sort((a, b) => a.t - b.t)) {
    if (e.type !== 'SHOT' || !e.made || !counts(e)) continue;
    cur[e.team] += e.points ?? 0;
    out.push({ t: e.t, ...cur });
  }
  return out;
}

export function leadChanges(game: GameBundle): number {
  let leader: TeamId | null = null;
  let changes = 0;
  for (const s of scoreTimeline(game)) {
    const now: TeamId | null = s.A > s.B ? 'A' : s.B > s.A ? 'B' : null;
    if (now && leader && now !== leader) changes++;
    if (now) leader = now;
  }
  return changes;
}

/** Short label for an event row: "3PT O", "REB", "AST". */
export function eventLabel(e: GameEvent, rule: ScoringRule): string {
  const L = shotLabels(rule);
  switch (e.type) {
    case 'SHOT':
      return e.beyondArc ? L.outside : L.inside;
    case 'REBOUND':
      return e.offensive ? 'OREB' : 'DREB';
    case 'ASSIST':
      return 'AST';
    case 'STEAL':
      return 'STL';
    case 'BLOCK':
      return 'BLK';
    case 'TURNOVER':
      return 'TO';
  }
}
