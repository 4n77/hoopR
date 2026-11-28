/**
 * Drill engine (section 6.3). Pure state machine: (config, state, shot) -> state.
 */
import type { CourtSpec, Point } from '../court';
import { spotAt } from '../zones';
import type { DrillConfig, DrillMode, Shot, SpotRange, SpotTarget } from './types';

export const DRILL_META: Record<DrillMode, { title: string; blurb: string }> = {
  FREE: { title: 'FREE SHOOT', blurb: 'No rules. Every shot tracked.' },
  FREE_THROWS: { title: 'FREE THROWS', blurb: 'One spot. Percentage and streaks.' },
  SPOT_UP: { title: 'SPOT-UP 5 SPOTS', blurb: 'Corner, wing, top, wing, corner. Move when told.' },
  AROUND_THE_WORLD: { title: 'AROUND THE WORLD', blurb: 'Seven spots in order. Make it to move on.' },
  LADDER: { title: 'DISTANCE LADDER', blurb: 'Start close. Step back after every make.' },
  TARGET: { title: 'TARGET', blurb: 'Make a number. Beat the clock.' },
  TIMED: { title: 'TIMED', blurb: 'Max makes before time runs out.' },
  CUSTOM: { title: 'CUSTOM', blurb: 'Your spots. Your targets.' },
};

export const DEFAULT_CONFIGS: Record<DrillMode, DrillConfig> = {
  FREE: { mode: 'FREE' },
  FREE_THROWS: { mode: 'FREE_THROWS', targetAttempts: 0 },
  SPOT_UP: { mode: 'SPOT_UP', range: 'THREE', shotsPerSpot: 10 },
  AROUND_THE_WORLD: { mode: 'AROUND_THE_WORLD', range: 'MID' },
  LADDER: { mode: 'LADDER', startM: 1.5, stepM: 1, maxM: 7.5 },
  TARGET: { mode: 'TARGET', targetMakes: 100 },
  TIMED: { mode: 'TIMED', durationSec: 300 },
  CUSTOM: { mode: 'CUSTOM', name: 'MY DRILL', spots: [] },
};

export function rangeDistance(court: CourtSpec, range: SpotRange): number {
  return range === 'THREE' ? court.threePointRadius + 0.3 : 4.5;
}

function fixedSpots(court: CourtSpec, range: SpotRange, angles: [number, string][], goal: SpotTarget['goal']): SpotTarget[] {
  const d = rangeDistance(court, range);
  return angles.map(([angle, label]) => {
    let position = spotAt(court, angle, d);
    // Corner threes sit just outside the straight corner line.
    if (range === 'THREE' && (angle <= 10 || angle >= 170)) {
      position = { x: Math.sign(position.x) * (court.cornerThreeX + 0.3), y: court.ringY };
    }
    return { label, position, goal };
  });
}

/** Spots for drills that move the shooter around. Empty for spot-less drills. */
export function drillSpots(config: DrillConfig, court: CourtSpec): SpotTarget[] {
  switch (config.mode) {
    case 'FREE_THROWS':
      return [
        {
          label: 'FREE THROW LINE',
          position: { x: 0, y: court.freeThrowY },
          goal: { type: 'ATTEMPTS', count: config.targetAttempts },
        },
      ];
    case 'SPOT_UP':
      return fixedSpots(
        court,
        config.range,
        [
          [180, 'LEFT CORNER'],
          [135, 'LEFT WING'],
          [90, 'TOP'],
          [45, 'RIGHT WING'],
          [0, 'RIGHT CORNER'],
        ],
        { type: 'ATTEMPTS', count: config.shotsPerSpot },
      );
    case 'AROUND_THE_WORLD':
      return fixedSpots(
        court,
        config.range,
        [
          [180, 'LEFT CORNER'],
          [150, 'LEFT BASELINE'],
          [120, 'LEFT WING'],
          [90, 'TOP'],
          [60, 'RIGHT WING'],
          [30, 'RIGHT BASELINE'],
          [0, 'RIGHT CORNER'],
        ],
        { type: 'MAKES', count: 1 },
      );
    case 'CUSTOM':
      return config.spots;
    default:
      return [];
  }
}

export interface DrillState {
  spotIndex: number;
  spotMakes: number;
  spotAttempts: number;
  /** Current distance for the ladder drill. */
  ladderM: number | null;
  complete: boolean;
  /** Prompt to show / speak, e.g. "MOVE TO LEFT WING". Cleared by the UI after display. */
  prompt: string | null;
  /** Total makes / attempts as seen by the drill. */
  made: number;
  attempts: number;
}

export function initDrill(config: DrillConfig, court: CourtSpec): DrillState {
  const spots = drillSpots(config, court);
  return {
    spotIndex: 0,
    spotMakes: 0,
    spotAttempts: 0,
    ladderM: config.mode === 'LADDER' ? config.startM : null,
    complete: config.mode === 'CUSTOM' && spots.length === 0,
    prompt: spots.length > 0 ? `START AT ${spots[0].label}` : config.mode === 'LADDER' ? `START AT ${config.startM.toFixed(1)}M` : null,
    made: 0,
    attempts: 0,
  };
}

export function applyShot(config: DrillConfig, court: CourtSpec, state: DrillState, made: boolean): DrillState {
  if (state.complete) return state;
  const next: DrillState = {
    ...state,
    made: state.made + (made ? 1 : 0),
    attempts: state.attempts + 1,
    spotMakes: state.spotMakes + (made ? 1 : 0),
    spotAttempts: state.spotAttempts + 1,
    prompt: null,
  };

  switch (config.mode) {
    case 'TARGET':
      if (next.made >= config.targetMakes) {
        next.complete = true;
        next.prompt = `${config.targetMakes} MADE`;
      }
      return next;
    case 'LADDER': {
      if (!made) return next;
      const step = (next.ladderM ?? config.startM) + config.stepM;
      if (step > config.maxM + 1e-9) {
        next.complete = true;
        next.prompt = 'LADDER COMPLETE';
      } else {
        next.ladderM = step;
        next.prompt = `STEP BACK TO ${step.toFixed(1)}M`;
      }
      next.spotMakes = 0;
      next.spotAttempts = 0;
      return next;
    }
    case 'FREE_THROWS':
    case 'SPOT_UP':
    case 'AROUND_THE_WORLD':
    case 'CUSTOM': {
      const spots = drillSpots(config, court);
      const spot = spots[next.spotIndex];
      if (!spot || spot.goal.count <= 0) return next;
      const progress = spot.goal.type === 'MAKES' ? next.spotMakes : next.spotAttempts;
      if (progress < spot.goal.count) return next;
      const idx = next.spotIndex + 1;
      if (idx >= spots.length) {
        next.complete = true;
        next.prompt = 'DRILL COMPLETE';
      } else {
        next.spotIndex = idx;
        next.spotMakes = 0;
        next.spotAttempts = 0;
        next.prompt = `MOVE TO ${spots[idx].label}`;
      }
      return next;
    }
    default:
      return next;
  }
}

/** Rebuild drill state from an ordered list of shots (used after the user edits a shot). */
export function replayDrill(config: DrillConfig, court: CourtSpec, shots: Pick<Shot, 'made'>[]): DrillState {
  return shots.reduce((s, shot) => applyShot(config, court, s, shot.made), initDrill(config, court));
}

export function checkTime(config: DrillConfig, state: DrillState, activeMs: number): DrillState {
  if (config.mode === 'TIMED' && !state.complete && activeMs >= config.durationSec * 1000) {
    return { ...state, complete: true, prompt: 'TIME' };
  }
  return state;
}

/** Where the shooter should be now, if the drill defines it. */
export function currentSpot(config: DrillConfig, court: CourtSpec, state: DrillState): { label: string; position: Point } | null {
  if (config.mode === 'LADDER' && state.ladderM != null) {
    return { label: `${state.ladderM.toFixed(1)}M`, position: spotAt(court, 90, state.ladderM) };
  }
  const spot = drillSpots(config, court)[state.spotIndex];
  return spot ? { label: spot.label, position: spot.position } : null;
}

/** One-line HUD progress text for the active drill. */
export function drillProgressLine(config: DrillConfig, court: CourtSpec, state: DrillState, activeMs: number): string | null {
  switch (config.mode) {
    case 'TARGET':
      return `${state.made} / ${config.targetMakes} MADE`;
    case 'TIMED': {
      const left = Math.max(0, config.durationSec * 1000 - activeMs);
      const s = Math.ceil(left / 1000);
      return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')} LEFT`;
    }
    case 'LADDER':
      return state.ladderM != null ? `RUNG ${state.ladderM.toFixed(1)}M · MAX ${config.maxM.toFixed(1)}M` : null;
    case 'FREE_THROWS':
      return config.targetAttempts > 0 ? `${state.attempts} / ${config.targetAttempts} SHOTS` : null;
    case 'SPOT_UP':
    case 'AROUND_THE_WORLD':
    case 'CUSTOM': {
      const spots = drillSpots(config, court);
      const spot = spots[state.spotIndex];
      if (!spot) return null;
      const progress = spot.goal.type === 'MAKES' ? state.spotMakes : state.spotAttempts;
      const unit = spot.goal.type === 'MAKES' ? 'MADE' : 'SHOTS';
      return `SPOT ${state.spotIndex + 1}/${spots.length} · ${spot.label} · ${progress}/${spot.goal.count} ${unit}`;
    }
    default:
      return null;
  }
}

export function drillTitle(config: DrillConfig): string {
  if (config.mode === 'CUSTOM') return config.name.toUpperCase();
  const base = DRILL_META[config.mode].title;
  if (config.mode === 'SPOT_UP' || config.mode === 'AROUND_THE_WORLD') {
    return `${base} · ${config.range === 'THREE' ? '3PT' : 'MID'}`;
  }
  return base;
}
