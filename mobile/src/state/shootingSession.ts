/**
 * Live solo shooting session state. All derived numbers (FG%, streaks, zones) are computed from
 * the shot list, so a flipped or deleted shot updates everything immediately.
 */
import { create } from 'zustand';
import { type CourtStandard, courtFor, type Point } from '../domain/court';
import { uid } from '../domain/player';
import { DEFAULT_CONFIGS, applyShot, checkTime, initDrill, replayDrill, type DrillState } from '../domain/shooting/drills';
import { locateShot } from '../domain/shooting/summary';
import type { DrillConfig, ShootingSession, Shot, ShotLocation, ShotSource, SoloCalibration } from '../domain/shooting/types';
import type { DistanceUnit } from '../domain/units';
import { store } from '../data/store';

export interface SetupDraft {
  drill: DrillConfig;
  playerId: string | null;
  unit: DistanceUnit;
  court: CourtStandard;
  calibration: SoloCalibration | null;
  location: string | null;
  /** Use the camera tracker (true) or manual tap logging (false). */
  autoTrack: boolean;
}

interface LiveState {
  setup: SetupDraft;
  sessionId: string | null;
  startedAt: number;
  activeMs: number;
  /** wall clock of the last resume; null when paused */
  runningSince: number | null;
  shots: Shot[];
  drill: DrillState | null;
  /** latest drill prompt and when it was issued (the HUD shows it for a few seconds) */
  prompt: string | null;
  promptAt: number;

  updateSetup(patch: Partial<SetupDraft>): void;
  start(): void;
  logShot(input: { made: boolean; location?: ShotLocation | null; courtPoint?: Point | null; source: ShotSource; confidence?: number }): Shot | null;
  flipShot(id: string): void;
  deleteShot(id: string): void;
  moveShot(id: string, courtPoint: Point): void;
  pause(): void;
  resume(): void;
  tick(): void;
  /** Saves (if any shots) and clears. Returns the saved session id or null. */
  end(): Promise<string | null>;
  discard(): void;
}

function elapsed(s: Pick<LiveState, 'activeMs' | 'runningSince'>, now = Date.now()) {
  return s.activeMs + (s.runningSince ? now - s.runningSince : 0);
}

export const useShootingSession = create<LiveState>((set, get) => ({
  setup: {
    drill: DEFAULT_CONFIGS.FREE,
    playerId: null,
    unit: 'm',
    court: 'FIBA',
    calibration: null,
    location: null,
    autoTrack: true,
  },
  sessionId: null,
  startedAt: 0,
  activeMs: 0,
  runningSince: null,
  shots: [],
  drill: null,
  prompt: null,
  promptAt: 0,

  updateSetup(patch) {
    set((s) => ({ setup: { ...s.setup, ...patch } }));
  },

  start() {
    const { setup } = get();
    const court = courtFor(setup.court);
    const drill = initDrill(setup.drill, court);
    const now = Date.now();
    set({ sessionId: uid(), startedAt: now, activeMs: 0, runningSince: now, shots: [], drill, prompt: drill.prompt, promptAt: now });
  },

  logShot({ made, location, courtPoint, source, confidence = 1 }) {
    const s = get();
    if (!s.sessionId || !s.drill || s.drill.complete) return null;
    const court = courtFor(s.setup.court);
    const loc = location ?? (courtPoint ? locateShot(court, courtPoint) : null);
    const shot: Shot = {
      id: uid(),
      sessionId: s.sessionId,
      seq: s.shots.length + 1,
      timestamp: Date.now(),
      made,
      location: loc,
      source,
      confidence,
      spotIndex: s.drill.ladderM == null && s.setup.drill.mode !== 'FREE' ? s.drill.spotIndex : null,
      edited: false,
    };
    let drill = applyShot(s.setup.drill, court, s.drill, made);
    drill = checkTime(s.setup.drill, drill, elapsed(s));
    const done = drill.complete && !s.drill.complete;
    set({ shots: [...s.shots, shot], drill, ...(drill.prompt ? { prompt: drill.prompt, promptAt: Date.now() } : {}), runningSince: done ? null : s.runningSince, activeMs: done ? elapsed(s) : s.activeMs });
    return shot;
  },

  flipShot(id) {
    const s = get();
    const shots = s.shots.map((x) => (x.id === id ? { ...x, made: !x.made, edited: true, confidence: 1 } : x));
    set({ shots, drill: rebuild(s, shots) });
  },

  deleteShot(id) {
    const s = get();
    const shots = s.shots.filter((x) => x.id !== id).map((x, i) => ({ ...x, seq: i + 1 }));
    set({ shots, drill: rebuild(s, shots) });
  },

  moveShot(id, courtPoint) {
    const s = get();
    const court = courtFor(s.setup.court);
    set({ shots: s.shots.map((x) => (x.id === id ? { ...x, location: locateShot(court, courtPoint), edited: true } : x)) });
  },

  pause() {
    const s = get();
    if (!s.runningSince) return;
    set({ activeMs: elapsed(s), runningSince: null });
  },

  resume() {
    const s = get();
    if (s.runningSince || s.drill?.complete) return;
    set({ runningSince: Date.now() });
  },

  tick() {
    const s = get();
    if (!s.drill || !s.runningSince) return;
    const drill = checkTime(s.setup.drill, s.drill, elapsed(s));
    if (drill !== s.drill) set({ drill, prompt: drill.prompt, promptAt: Date.now(), activeMs: elapsed(s), runningSince: drill.complete ? null : s.runningSince });
  },

  async end() {
    const s = get();
    if (!s.sessionId) return null;
    const id = s.sessionId;
    const durationMs = elapsed(s);
    if (s.shots.length === 0) {
      get().discard();
      return null;
    }
    const session: ShootingSession = {
      id,
      playerId: s.setup.playerId,
      drill: s.setup.drill,
      startedAt: s.startedAt,
      endedAt: Date.now(),
      durationMs,
      location: s.setup.location,
      court: s.setup.court,
      unit: s.setup.unit,
      calibration: s.setup.calibration,
      made: s.shots.filter((x) => x.made).length,
      attempts: s.shots.length,
      completed: !!s.drill?.complete,
    };
    await store.saveShootingSession(session, s.shots);
    get().discard();
    return id;
  },

  discard() {
    set({ sessionId: null, shots: [], drill: null, prompt: null, promptAt: 0, activeMs: 0, runningSince: null, startedAt: 0 });
  },
}));

function rebuild(s: LiveState, shots: Shot[]): DrillState | null {
  if (!s.drill) return null;
  const court = courtFor(s.setup.court);
  return checkTime(s.setup.drill, replayDrill(s.setup.drill, court, shots), elapsed(s));
}

export function activeElapsed(): number {
  return elapsed(useShootingSession.getState());
}
