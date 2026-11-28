import { FIBA } from '../court';
import { applyShot, checkTime, drillSpots, initDrill, replayDrill, drillProgressLine } from '../shooting/drills';
import { currentStreak, hotAndCold, locateShot, longestStreak, personalBests, sessionString, summarise, trend } from '../shooting/summary';
import type { DrillConfig, ShootingSession, Shot } from '../shooting/types';
import { spotAt } from '../zones';

let n = 0;
function shot(made: boolean, angle = 90, dist = 5, extra: Partial<Shot> = {}): Shot {
  n++;
  return {
    id: `s${n}`,
    sessionId: 'sess',
    seq: n,
    timestamp: n * 1000,
    made,
    location: locateShot(FIBA, spotAt(FIBA, angle, dist)),
    source: 'MANUAL',
    confidence: 1,
    spotIndex: null,
    edited: false,
    ...extra,
  };
}

beforeEach(() => {
  n = 0;
});

describe('streaks and strings', () => {
  const shots = [true, true, false, true, true, true, false].map((m) => shot(m));
  it('longest and current streak', () => {
    expect(longestStreak(shots)).toBe(3);
    expect(currentStreak(shots)).toBe(-1);
    expect(currentStreak(shots.slice(0, 6))).toBe(3);
    expect(currentStreak([])).toBe(0);
  });
  it('session string uses O for made, X for missed', () => {
    expect(sessionString(shots)).toBe('O O X O O O X');
  });
});

describe('summary', () => {
  it('computes zone and angle splits, longest make and averages', () => {
    const shots = [
      shot(true, 90, 7.2), // three, centre
      shot(false, 90, 7.2),
      shot(true, 45, 2), // short, right wing
      shot(true, 135, 4), // mid, left wing
      { ...shot(false), location: null }, // unplaced shot still counts
    ];
    const s = summarise(shots);
    expect(s.made).toBe(3);
    expect(s.attempts).toBe(5);
    expect(s.pct).toBeCloseTo(0.6);
    expect(s.longestMakeM).toBeCloseTo(7.2);
    expect(s.avgDistanceM).toBeCloseTo((7.2 + 7.2 + 2 + 4) / 4);
    expect(s.zones.find((z) => z.key === 'THREE')).toMatchObject({ made: 1, attempts: 2, pct: 0.5 });
    expect(s.angles.find((z) => z.key === 'RIGHT_WING')).toMatchObject({ made: 1, attempts: 1 });
    expect(s.threes).toEqual({ made: 1, attempts: 2 });
  });

  it('hot and cold spots need 5 attempts', () => {
    const shots = [
      ...[1, 1, 1, 1, 0].map((m) => shot(!!m, 90, 2)), // short centre 80%
      ...[1, 0, 0, 0, 0].map((m) => shot(!!m, 10, 7.2)), // three right corner 20%
      shot(true, 135, 4),
    ];
    const { hot, cold } = hotAndCold(shots);
    expect(hot?.pct).toBeCloseTo(0.8);
    expect(cold?.pct).toBeCloseTo(0.2);
    expect(hotAndCold(shots.slice(0, 4))).toEqual({ hot: null, cold: null });
  });

  it('personal bests and trends', () => {
    const mk = (id: string, date: number, results: number[], dist = 7.2): { session: ShootingSession; shots: Shot[] } => ({
      session: {
        id,
        playerId: null,
        drill: { mode: 'FREE' },
        startedAt: date,
        endedAt: date + 1,
        durationMs: 1,
        location: null,
        court: 'FIBA',
        unit: 'm',
        calibration: null,
        made: 0,
        attempts: 0,
        completed: true,
      },
      shots: results.map((m) => shot(!!m, 90, dist)),
    });
    const a = mk('a', 2, Array(20).fill(1).map((_, i) => (i % 2 ? 1 : 0)));
    const b = mk('b', 1, [...Array(15).fill(1), ...Array(5).fill(0)]);
    const bests = personalBests([a, b]);
    expect(bests.bestPct?.sessionId).toBe('b');
    expect(bests.mostMakes?.made).toBe(15);
    expect(bests.longestStreak?.streak).toBe(15);
    expect(bests.bestThree?.sessionId).toBe('b');
    const t = trend([a, b]);
    expect(t.map((p) => p.sessionId)).toEqual(['b', 'a']);
    expect(trend([a, b], 'AT_RIM')).toEqual([]);
  });
});

describe('drills', () => {
  it('spot-up moves after N attempts and completes after 5 spots', () => {
    const cfg: DrillConfig = { mode: 'SPOT_UP', range: 'THREE', shotsPerSpot: 2 };
    let s = initDrill(cfg, FIBA);
    expect(s.prompt).toBe('START AT LEFT CORNER');
    s = applyShot(cfg, FIBA, s, true);
    s = applyShot(cfg, FIBA, s, false);
    expect(s.spotIndex).toBe(1);
    expect(s.prompt).toBe('MOVE TO LEFT WING');
    for (let i = 0; i < 8; i++) s = applyShot(cfg, FIBA, s, true);
    expect(s.complete).toBe(true);
    expect(s.attempts).toBe(10);
    // Corner spots sit outside the corner three line
    const spots = drillSpots(cfg, FIBA);
    expect(spots[0].position.x).toBeLessThan(-FIBA.cornerThreeX);
  });

  it('around the world requires a make to move on', () => {
    const cfg: DrillConfig = { mode: 'AROUND_THE_WORLD', range: 'MID' };
    let s = initDrill(cfg, FIBA);
    s = applyShot(cfg, FIBA, s, false);
    s = applyShot(cfg, FIBA, s, false);
    expect(s.spotIndex).toBe(0);
    s = applyShot(cfg, FIBA, s, true);
    expect(s.spotIndex).toBe(1);
    for (let i = 0; i < 6; i++) s = applyShot(cfg, FIBA, s, true);
    expect(s.complete).toBe(true);
    expect(drillProgressLine(cfg, FIBA, initDrill(cfg, FIBA), 0)).toBe('SPOT 1/7 · LEFT CORNER · 0/1 MADE');
  });

  it('ladder steps back on makes and stops at max', () => {
    const cfg: DrillConfig = { mode: 'LADDER', startM: 1.5, stepM: 1.5, maxM: 4.5 };
    let s = initDrill(cfg, FIBA);
    s = applyShot(cfg, FIBA, s, false);
    expect(s.ladderM).toBe(1.5);
    s = applyShot(cfg, FIBA, s, true);
    expect(s.ladderM).toBe(3);
    expect(s.prompt).toBe('STEP BACK TO 3.0M');
    s = applyShot(cfg, FIBA, s, true);
    s = applyShot(cfg, FIBA, s, true);
    expect(s.complete).toBe(true);
  });

  it('target and timed', () => {
    const target: DrillConfig = { mode: 'TARGET', targetMakes: 2 };
    expect(replayDrill(target, FIBA, [{ made: true }, { made: false }, { made: true }]).complete).toBe(true);
    const timed: DrillConfig = { mode: 'TIMED', durationSec: 60 };
    const s = initDrill(timed, FIBA);
    expect(checkTime(timed, s, 59_000).complete).toBe(false);
    expect(checkTime(timed, s, 60_000).complete).toBe(true);
    expect(drillProgressLine(timed, FIBA, s, 15_500)).toBe('0:45 LEFT');
  });

  it('replay gives the same state as live application (used after edits)', () => {
    const cfg: DrillConfig = { mode: 'SPOT_UP', range: 'MID', shotsPerSpot: 3 };
    const results = [true, false, true, true, true, false, false];
    let live = initDrill(cfg, FIBA);
    for (const r of results) live = applyShot(cfg, FIBA, live, r);
    const replay = replayDrill(cfg, FIBA, results.map((made) => ({ made })));
    expect({ ...replay, prompt: null }).toEqual({ ...live, prompt: null });
  });

  it('custom drill with no spots is complete immediately', () => {
    expect(initDrill({ mode: 'CUSTOM', name: 'X', spots: [] }, FIBA).complete).toBe(true);
  });
});
