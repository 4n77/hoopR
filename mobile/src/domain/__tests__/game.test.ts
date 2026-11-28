import { FIBA, landmarkPosition } from '../court';
import { apply, computeHomography } from '../homography';
import { ballTrail, floorRing, hitTest, sampleAt } from '../game/playback';
import { boxScore, eventLabel, leadChanges, scoreTimeline } from '../game/stats';
import type { GameBundle, GameEvent, TrackSeries } from '../game/types';

function track(playerId: string, n: number, opts: { hideFrom?: number } = {}): TrackSeries {
  const box: number[] = [];
  const court: number[] = [];
  const idConf: number[] = [];
  for (let i = 0; i < n; i++) {
    const hidden = opts.hideFrom != null && i >= opts.hideFrom;
    box.push(...(hidden ? [NaN, NaN, NaN, NaN] : [0.1 + i * 0.01, 0.5, 0.05, 0.2]));
    court.push(...(hidden ? [NaN, NaN] : [i * 0.1, 3]));
    idConf.push(1);
  }
  return { playerId, t0: 0, hz: 10, box, kp: [], court, idConf };
}

let k = 0;
function ev(e: Partial<GameEvent> & Pick<GameEvent, 'type' | 'playerId' | 'team' | 't'>): GameEvent {
  return { id: `e${k++}`, relatedPlayerId: null, confidence: 0.95, reviewed: false, ...e };
}

function game(events: GameEvent[], tracks: TrackSeries[]): GameBundle {
  return {
    version: 1,
    id: 'g',
    title: 'T',
    createdAt: 0,
    video: { uri: null, width: 1920, height: 1080, fps: 30, durationMs: 60000 },
    court: { standard: 'FIBA', imageToCourt: null, courtToImage: null },
    scoring: 'TWOS_THREES',
    gameTo: 21,
    teams: [
      { id: 'A', name: 'Shirts', color: '#fff' },
      { id: 'B', name: 'Skins', color: '#000' },
    ],
    players: [
      { id: 'a1', name: 'Ann', nickname: null, team: 'A', profileId: null },
      { id: 'a2', name: 'Al', nickname: null, team: 'A', profileId: null },
      { id: 'b1', name: 'Bo', nickname: null, team: 'B', profileId: null },
    ],
    tracks,
    ball: null,
    events,
  };
}

describe('box score', () => {
  const events = [
    ev({ t: 1000, type: 'SHOT', playerId: 'a1', team: 'A', made: true, points: 3, beyondArc: true }),
    ev({ t: 1000, type: 'ASSIST', playerId: 'a2', relatedPlayerId: 'a1', team: 'A' }),
    ev({ t: 3000, type: 'SHOT', playerId: 'b1', team: 'B', made: false, points: 2, beyondArc: false }),
    ev({ t: 3100, type: 'BLOCK', playerId: 'a2', relatedPlayerId: 'b1', team: 'A' }),
    ev({ t: 3500, type: 'REBOUND', playerId: 'a1', team: 'A', offensive: false }),
    ev({ t: 5000, type: 'STEAL', playerId: 'b1', relatedPlayerId: 'a1', team: 'B' }),
    ev({ t: 5000, type: 'TURNOVER', playerId: 'a1', team: 'A' }),
    ev({ t: 6000, type: 'SHOT', playerId: 'b1', team: 'B', made: true, points: 2, beyondArc: false }),
    ev({ t: 7000, type: 'SHOT', playerId: 'a1', team: 'A', made: true, points: 2, confidence: 0.4 }), // needs review
  ];
  const g = game(events, [track('a1', 100), track('a2', 100, { hideFrom: 40 }), track('b1', 100)]);

  it('counts shots, splits, rebounds, assists, steals, blocks', () => {
    const bs = boxScore(g);
    const a1 = bs.lines.find((l) => l.playerId === 'a1')!;
    expect(a1).toMatchObject({ pts: 3, fgm: 1, fga: 1, outM: 1, outA: 1, inA: 0, reb: 1, dreb: 1, tov: 1 });
    expect(a1.fgPct).toBe(1);
    expect(a1.efg).toBeCloseTo(1.5);
    const a2 = bs.lines.find((l) => l.playerId === 'a2')!;
    expect(a2).toMatchObject({ ast: 1, blk: 1 });
    const b1 = bs.lines.find((l) => l.playerId === 'b1')!;
    expect(b1).toMatchObject({ pts: 2, fgm: 1, fga: 2, inM: 1, inA: 2, stl: 1 });
    expect(b1.inPct).toBe(0.5);
    expect(bs.score).toEqual({ A: 3, B: 2 });
  });

  it('low-confidence events wait for review instead of counting', () => {
    expect(boxScore(g).pendingReview).toBe(1);
    const reviewed = game(events.map((e) => (e.confidence < 0.7 ? { ...e, reviewed: true } : e)), g.tracks);
    expect(boxScore(reviewed).score.A).toBe(5);
  });

  it('is time-aware for the live HUD', () => {
    expect(boxScore(g, 2000).score).toEqual({ A: 3, B: 0 });
    expect(boxScore(g, 500).lines.every((l) => l.pts === 0)).toBe(true);
  });

  it('plus/minus only for players on court', () => {
    const bs = boxScore(g);
    // a2 left at 4s (sample 40): +3 for the a1 three, not -2 for b1's basket at 6s
    expect(bs.lines.find((l) => l.playerId === 'a2')!.plusMinus).toBe(3);
    expect(bs.lines.find((l) => l.playerId === 'a1')!.plusMinus).toBe(1);
    expect(bs.lines.find((l) => l.playerId === 'a2')!.onCourtMs).toBe(4000);
  });

  it('score timeline, lead changes, labels', () => {
    const g2 = game(
      [
        ev({ t: 1, type: 'SHOT', playerId: 'a1', team: 'A', made: true, points: 2 }),
        ev({ t: 2, type: 'SHOT', playerId: 'b1', team: 'B', made: true, points: 3, beyondArc: true }),
        ev({ t: 3, type: 'SHOT', playerId: 'a1', team: 'A', made: true, points: 2 }),
      ],
      [],
    );
    expect(scoreTimeline(g2).map((s) => `${s.A}-${s.B}`)).toEqual(['0-0', '2-0', '2-3', '4-3']);
    expect(leadChanges(g2)).toBe(2);
    expect(eventLabel(g2.events[1], 'TWOS_THREES')).toBe('3PT');
    expect(eventLabel(g2.events[1], 'ONES_TWOS')).toBe('2PT');
  });
});

describe('playback geometry', () => {
  it('interpolates between samples and hides gaps', () => {
    const tr = track('a1', 10, { hideFrom: 6 });
    const s = sampleAt(tr, 150)!;
    expect(s.box[0]).toBeCloseTo(0.115);
    expect(s.court!.x).toBeCloseTo(0.15);
    expect(sampleAt(tr, 580)).toBeNull();
    expect(sampleAt(tr, -200)).toBeNull();
  });

  it('projects a perspective-correct floor ring with a homography', () => {
    const truth = [0.04, 0.012, 0.5, -0.002, -0.03, 0.85, 0.0005, 0.06, 1] as const;
    const pairs = (['BASELINE_LEFT_CORNER', 'BASELINE_RIGHT_CORNER', 'FT_LINE_LEFT', 'FT_LINE_RIGHT'] as const).map((lm) => {
      const c = landmarkPosition(FIBA, lm);
      return { court: c, image: apply([...truth] as never, c) };
    });
    const h = computeHomography(pairs)!;
    const ring = floorRing({ box: [0.5, 0.5, 0.05, 0.2], kp: null, court: { x: 0, y: 5 }, idConf: 1 }, h.courtToImage);
    expect(ring).toHaveLength(36);
    const centre = ring.reduce((a, p) => ({ x: a.x + p.x / 36, y: a.y + p.y / 36 }), { x: 0, y: 0 });
    const feet = apply([...truth] as never, { x: 0, y: 5 });
    expect(Math.hypot(centre.x - feet.x, centre.y - feet.y)).toBeLessThan(0.01);
    // fallback ellipse sits at the bottom of the box
    const e = floorRing({ box: [0.5, 0.5, 0.1, 0.2], kp: null, court: null, idConf: 1 }, null);
    expect(Math.max(...e.map((p) => p.y))).toBeGreaterThan(0.6);
  });

  it('hit test prefers the smaller (front) box', () => {
    const s = (cx: number, w: number) => ({ box: [cx, 0.5, w, w * 2] as [number, number, number, number], kp: null, court: null, idConf: 1 });
    expect(hitTest([{ playerId: 'big', s: s(0.5, 0.2) }, { playerId: 'small', s: s(0.52, 0.06) }], { x: 0.52, y: 0.5 })).toBe('small');
    expect(hitTest([{ playerId: 'big', s: s(0.5, 0.2) }], { x: 0.9, y: 0.9 })).toBeNull();
  });

  it('ball trail returns recent visible positions', () => {
    const xy = Array.from({ length: 20 }, (_, i) => (i % 2 ? 0.5 : i / 20));
    expect(ballTrail({ t0: 0, hz: 10, xy }, 900, 300).length).toBe(4);
  });
});
