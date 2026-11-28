/**
 * Processed game bundle: what the tracking pipeline produces and the playback screen consumes.
 * Image coordinates are normalised (0..1) to the video frame. Court coordinates are metres
 * (see domain/court.ts). Missing samples are NaN (player off screen, occluded, not yet entered).
 */
import type { CourtStandard } from '../court';
import type { Mat3 } from '../homography';

export type TeamId = 'A' | 'B';
export type ScoringRule = 'ONES_TWOS' | 'TWOS_THREES';

export interface GameTeam {
  id: TeamId;
  name: string;
  /** Shirt colour sampled from video (used for tags and the scoreboard). */
  color: string;
}

export interface GamePlayer {
  id: string;
  name: string;
  nickname: string | null;
  team: TeamId;
  /** Linked roster profile, if confirmed in WHO'S WHO. */
  profileId: string | null;
}

/** COCO-17 keypoint order, as output by YOLO pose models. */
export const KEYPOINTS = ['nose', 'l_eye', 'r_eye', 'l_ear', 'r_ear', 'l_shoulder', 'r_shoulder', 'l_elbow', 'r_elbow', 'l_wrist', 'r_wrist', 'l_hip', 'r_hip', 'l_knee', 'r_knee', 'l_ankle', 'r_ankle'] as const;

/** Bones for the stick-figure overlay (pairs of keypoint indices). */
export const SKELETON: [number, number][] = [
  [5, 6],
  [5, 7],
  [7, 9],
  [6, 8],
  [8, 10],
  [5, 11],
  [6, 12],
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [0, 5],
  [0, 6],
];

/** One player's track, sampled at a fixed rate from t0. */
export interface TrackSeries {
  playerId: string;
  t0: number;
  hz: number;
  /** [cx, cy, w, h] per sample, normalised image coords. */
  box: number[];
  /** 17 × [x, y, conf] per sample, or empty if no pose. */
  kp: number[];
  /** [x, y] court metres per sample (feet position). */
  court: number[];
  /** Identity confidence per sample, 0..1. Drops while occluded or when re-ID is unsure. */
  idConf: number[];
}

export interface BallSeries {
  t0: number;
  hz: number;
  /** [x, y] per sample, normalised image coords; NaN when not seen. */
  xy: number[];
}

export type GameEventType = 'SHOT' | 'REBOUND' | 'ASSIST' | 'STEAL' | 'BLOCK' | 'TURNOVER';

export interface GameEvent {
  id: string;
  t: number;
  type: GameEventType;
  playerId: string;
  /** Passer for an assist, shooter for a block, player who lost the ball for a steal. */
  relatedPlayerId: string | null;
  team: TeamId;
  made?: boolean;
  /** Shot value under this game's scoring rule. */
  points?: number;
  /** True if the shot was taken from behind the arc. */
  beyondArc?: boolean;
  courtX?: number;
  courtY?: number;
  distanceM?: number;
  offensive?: boolean;
  confidence: number;
  reviewed: boolean;
}

export interface GameBundle {
  version: 1;
  id: string;
  title: string;
  /** Generated demo data, not a real game. */
  sample?: boolean;
  createdAt: number;
  video: { uri: string | null; width: number; height: number; fps: number; durationMs: number };
  court: { standard: CourtStandard; imageToCourt: Mat3 | null; courtToImage: Mat3 | null };
  scoring: ScoringRule;
  gameTo: number;
  teams: [GameTeam, GameTeam];
  players: GamePlayer[];
  tracks: TrackSeries[];
  ball: BallSeries | null;
  events: GameEvent[];
}

/** Events at or above this confidence count automatically; below it they wait in NEEDS REVIEW. */
export const REVIEW_THRESHOLD = 0.7;

export function counts(e: GameEvent): boolean {
  return e.reviewed || e.confidence >= REVIEW_THRESHOLD;
}
