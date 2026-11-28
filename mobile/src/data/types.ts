import type { Player } from '../domain/player';
import type { ShootingSession, Shot } from '../domain/shooting/types';

export interface SessionWithShots {
  session: ShootingSession;
  shots: Shot[];
}

export interface Settings {
  unit: 'm' | 'ft';
  voiceCallouts: boolean;
  voiceCommands: boolean;
  hudLayout: 'CORNER' | 'FULL';
  autoDeleteRawVideo: boolean;
  blurGuestFaces: boolean;
  shareCorrections: boolean;
  defaultCourt: 'FIBA' | 'NBA';
}

export const DEFAULT_SETTINGS: Settings = {
  unit: 'm',
  voiceCallouts: true,
  voiceCommands: false,
  hudLayout: 'CORNER',
  autoDeleteRawVideo: false,
  blurGuestFaces: true,
  shareCorrections: false,
  defaultCourt: 'FIBA',
};

export interface GameMeta {
  id: string;
  title: string;
  createdAt: number;
  videoUri: string | null;
  score: { A: number; B: number };
  teams: { A: string; B: string };
}

/** Local, offline-first store. Solo shooting never needs the network. */
export interface LocalStore {
  init(): Promise<void>;

  saveShootingSession(session: ShootingSession, shots: Shot[]): Promise<void>;
  getShootingSession(id: string): Promise<SessionWithShots | null>;
  listShootingSessions(opts?: { playerId?: string | null }): Promise<SessionWithShots[]>;
  deleteShootingSession(id: string): Promise<void>;

  listPlayers(): Promise<Player[]>;
  getPlayer(id: string): Promise<Player | null>;
  upsertPlayer(p: Player): Promise<void>;
  /** Removes the profile and its photo. With `withStats`, also removes everything they logged. */
  deletePlayer(id: string, opts: { withStats: boolean }): Promise<void>;

  listGames(): Promise<GameMeta[]>;
  /** Raw bundle JSON (see domain/game/types.ts) plus where the video lives on this device. */
  getGame(id: string): Promise<{ meta: GameMeta; bundleJson: string } | null>;
  saveGame(meta: GameMeta, bundleJson: string): Promise<void>;
  deleteGame(id: string): Promise<void>;

  getSettings(): Promise<Settings>;
  saveSettings(s: Settings): Promise<void>;

  /** Wipes everything on this device. */
  eraseAll(): Promise<void>;
}
