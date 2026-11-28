import type { CourtStandard, Point } from '../court';
import type { Mat3, CalibrationQuality } from '../homography';
import type { DistanceUnit } from '../units';
import type { AngleZone, DistanceZone } from '../zones';

export type DrillMode =
  | 'FREE'
  | 'FREE_THROWS'
  | 'SPOT_UP'
  | 'AROUND_THE_WORLD'
  | 'LADDER'
  | 'TARGET'
  | 'TIMED'
  | 'CUSTOM';

export type SpotRange = 'MID' | 'THREE';

export interface SpotTarget {
  label: string;
  /** Court position of the spot (metres). */
  position: Point;
  goal: { type: 'ATTEMPTS' | 'MAKES'; count: number };
}

export type DrillConfig =
  | { mode: 'FREE' }
  | { mode: 'FREE_THROWS'; targetAttempts: number /* 0 = open-ended */ }
  | { mode: 'SPOT_UP'; range: SpotRange; shotsPerSpot: number }
  | { mode: 'AROUND_THE_WORLD'; range: SpotRange }
  | { mode: 'LADDER'; startM: number; stepM: number; maxM: number }
  | { mode: 'TARGET'; targetMakes: number }
  | { mode: 'TIMED'; durationSec: number }
  | { mode: 'CUSTOM'; name: string; spots: SpotTarget[] };

export interface ShotLocation {
  courtX: number;
  courtY: number;
  distanceM: number;
  zone: DistanceZone;
  angleZone: AngleZone;
}

export type ShotSource = 'AUTO' | 'MANUAL';

export interface Shot {
  id: string;
  sessionId: string;
  /** 1-based order within the session. */
  seq: number;
  /** ms since epoch */
  timestamp: number;
  made: boolean;
  /** null when the tracker could not place the shooter (counts toward makes/attempts, not the chart). */
  location: ShotLocation | null;
  source: ShotSource;
  /** 0..1. Manual shots are 1. */
  confidence: number;
  /** Index of the drill spot this shot was taken at, if the drill has spots. */
  spotIndex: number | null;
  /** True if the user flipped make/miss or moved the shot after it was logged. */
  edited: boolean;
}

export interface SoloCalibration {
  court: CourtStandard;
  /** Ring centre in normalised image coordinates (0..1). */
  ringImage: Point;
  /** Approximate ring radius in normalised image width units. */
  ringRadiusImage: number;
  imageToCourt: Mat3;
  courtToImage: Mat3;
  quality: CalibrationQuality;
  errorM: number;
}

export interface ShootingSession {
  id: string;
  playerId: string | null;
  drill: DrillConfig;
  startedAt: number;
  endedAt: number | null;
  /** Active time (excludes pauses). */
  durationMs: number;
  location: string | null;
  court: CourtStandard;
  unit: DistanceUnit;
  calibration: SoloCalibration | null;
  made: number;
  attempts: number;
  /** Whether the drill reached its end condition. */
  completed: boolean;
}
