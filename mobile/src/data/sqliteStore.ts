/** On-device SQLite store (iOS / Android). Works fully offline. */
import * as SQLite from 'expo-sqlite';
import type { Player } from '../domain/player';
import type { ShootingSession, Shot } from '../domain/shooting/types';
import { DEFAULT_SETTINGS, type GameMeta, type LocalStore, type SessionWithShots, type Settings } from './types';

const SCHEMA = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
CREATE TABLE IF NOT EXISTS players (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  nickname TEXT,
  photo_uri TEXT,
  height_cm REAL,
  position TEXT,
  hand TEXT,
  usual_kit TEXT,
  consent_status TEXT NOT NULL DEFAULT 'NONE',
  consent_date INTEGER,
  is_me INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS shooting_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  player_id TEXT REFERENCES players(id) ON DELETE SET NULL,
  mode TEXT NOT NULL,
  drill_json TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  ended_at INTEGER,
  duration_ms INTEGER NOT NULL,
  location TEXT,
  court TEXT NOT NULL,
  unit TEXT NOT NULL,
  calibration_json TEXT,
  made INTEGER NOT NULL,
  attempts INTEGER NOT NULL,
  completed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_sessions_player ON shooting_sessions(player_id, started_at);
CREATE TABLE IF NOT EXISTS shots (
  id TEXT PRIMARY KEY NOT NULL,
  shooting_session_id TEXT NOT NULL REFERENCES shooting_sessions(id) ON DELETE CASCADE,
  sequence_number INTEGER NOT NULL,
  timestamp INTEGER NOT NULL,
  made INTEGER NOT NULL,
  court_x REAL,
  court_y REAL,
  distance_m REAL,
  zone TEXT,
  angle_zone TEXT,
  source TEXT NOT NULL,
  confidence REAL NOT NULL,
  spot_index INTEGER,
  edited INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS idx_shots_session ON shots(shooting_session_id, sequence_number);
CREATE TABLE IF NOT EXISTS games (
  id TEXT PRIMARY KEY NOT NULL,
  created_at INTEGER NOT NULL,
  meta_json TEXT NOT NULL,
  bundle_json TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  json TEXT NOT NULL
);
`;

type SessionRow = {
  id: string;
  player_id: string | null;
  drill_json: string;
  started_at: number;
  ended_at: number | null;
  duration_ms: number;
  location: string | null;
  court: string;
  unit: string;
  calibration_json: string | null;
  made: number;
  attempts: number;
  completed: number;
};

type ShotRow = {
  id: string;
  shooting_session_id: string;
  sequence_number: number;
  timestamp: number;
  made: number;
  court_x: number | null;
  court_y: number | null;
  distance_m: number | null;
  zone: string | null;
  angle_zone: string | null;
  source: string;
  confidence: number;
  spot_index: number | null;
  edited: number;
};

type PlayerRow = {
  id: string;
  name: string;
  nickname: string | null;
  photo_uri: string | null;
  height_cm: number | null;
  position: string | null;
  hand: string | null;
  usual_kit: string | null;
  consent_status: string;
  consent_date: number | null;
  is_me: number;
  created_at: number;
};

function toSession(r: SessionRow): ShootingSession {
  return {
    id: r.id,
    playerId: r.player_id,
    drill: JSON.parse(r.drill_json),
    startedAt: r.started_at,
    endedAt: r.ended_at,
    durationMs: r.duration_ms,
    location: r.location,
    court: r.court as ShootingSession['court'],
    unit: r.unit as ShootingSession['unit'],
    calibration: r.calibration_json ? JSON.parse(r.calibration_json) : null,
    made: r.made,
    attempts: r.attempts,
    completed: !!r.completed,
  };
}

function toShot(r: ShotRow): Shot {
  return {
    id: r.id,
    sessionId: r.shooting_session_id,
    seq: r.sequence_number,
    timestamp: r.timestamp,
    made: !!r.made,
    location:
      r.court_x != null && r.court_y != null && r.distance_m != null && r.zone && r.angle_zone
        ? { courtX: r.court_x, courtY: r.court_y, distanceM: r.distance_m, zone: r.zone as never, angleZone: r.angle_zone as never }
        : null,
    source: r.source as Shot['source'],
    confidence: r.confidence,
    spotIndex: r.spot_index,
    edited: !!r.edited,
  };
}

function toPlayer(r: PlayerRow): Player {
  return {
    id: r.id,
    name: r.name,
    nickname: r.nickname,
    photoUri: r.photo_uri,
    heightCm: r.height_cm,
    position: r.position,
    hand: (r.hand as Player['hand']) ?? null,
    usualKit: r.usual_kit,
    consentStatus: r.consent_status as Player['consentStatus'],
    consentDate: r.consent_date,
    isMe: !!r.is_me,
    createdAt: r.created_at,
  };
}

export function createSqliteStore(name = 'runback.db'): LocalStore {
  let db: SQLite.SQLiteDatabase;

  async function shotsFor(ids: string[]): Promise<Map<string, Shot[]>> {
    const map = new Map<string, Shot[]>();
    if (ids.length === 0) return map;
    const rows = await db.getAllAsync<ShotRow>(
      `SELECT * FROM shots WHERE shooting_session_id IN (${ids.map(() => '?').join(',')}) ORDER BY sequence_number`,
      ids,
    );
    for (const r of rows) {
      const list = map.get(r.shooting_session_id) ?? [];
      list.push(toShot(r));
      map.set(r.shooting_session_id, list);
    }
    return map;
  }

  return {
    async init() {
      db = await SQLite.openDatabaseAsync(name);
      await db.execAsync(SCHEMA);
    },

    async saveShootingSession(s, shots) {
      await db.withTransactionAsync(async () => {
        await db.runAsync(
          `INSERT OR REPLACE INTO shooting_sessions
           (id, player_id, mode, drill_json, started_at, ended_at, duration_ms, location, court, unit, calibration_json, made, attempts, completed)
           VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
          [s.id, s.playerId, s.drill.mode, JSON.stringify(s.drill), s.startedAt, s.endedAt, s.durationMs, s.location, s.court, s.unit, s.calibration ? JSON.stringify(s.calibration) : null, s.made, s.attempts, s.completed ? 1 : 0],
        );
        await db.runAsync('DELETE FROM shots WHERE shooting_session_id = ?', [s.id]);
        for (const shot of shots) {
          const l = shot.location;
          await db.runAsync(
            `INSERT INTO shots (id, shooting_session_id, sequence_number, timestamp, made, court_x, court_y, distance_m, zone, angle_zone, source, confidence, spot_index, edited)
             VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
            [shot.id, s.id, shot.seq, shot.timestamp, shot.made ? 1 : 0, l?.courtX ?? null, l?.courtY ?? null, l?.distanceM ?? null, l?.zone ?? null, l?.angleZone ?? null, shot.source, shot.confidence, shot.spotIndex, shot.edited ? 1 : 0],
          );
        }
      });
    },

    async getShootingSession(id) {
      const row = await db.getFirstAsync<SessionRow>('SELECT * FROM shooting_sessions WHERE id = ?', [id]);
      if (!row) return null;
      const shots = await shotsFor([id]);
      return { session: toSession(row), shots: shots.get(id) ?? [] };
    },

    async listShootingSessions(opts) {
      const rows =
        opts?.playerId === undefined
          ? await db.getAllAsync<SessionRow>('SELECT * FROM shooting_sessions ORDER BY started_at DESC')
          : opts.playerId === null
            ? await db.getAllAsync<SessionRow>('SELECT * FROM shooting_sessions WHERE player_id IS NULL ORDER BY started_at DESC')
            : await db.getAllAsync<SessionRow>('SELECT * FROM shooting_sessions WHERE player_id = ? ORDER BY started_at DESC', [opts.playerId]);
      const shots = await shotsFor(rows.map((r) => r.id));
      return rows.map((r): SessionWithShots => ({ session: toSession(r), shots: shots.get(r.id) ?? [] }));
    },

    async deleteShootingSession(id) {
      await db.runAsync('DELETE FROM shooting_sessions WHERE id = ?', [id]);
    },

    async listPlayers() {
      const rows = await db.getAllAsync<PlayerRow>('SELECT * FROM players ORDER BY name COLLATE NOCASE');
      return rows.map(toPlayer);
    },

    async getPlayer(id) {
      const r = await db.getFirstAsync<PlayerRow>('SELECT * FROM players WHERE id = ?', [id]);
      return r ? toPlayer(r) : null;
    },

    async upsertPlayer(p) {
      await db.runAsync(
        `INSERT OR REPLACE INTO players (id, name, nickname, photo_uri, height_cm, position, hand, usual_kit, consent_status, consent_date, is_me, created_at)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
        [p.id, p.name, p.nickname, p.photoUri, p.heightCm, p.position, p.hand, p.usualKit, p.consentStatus, p.consentDate, p.isMe ? 1 : 0, p.createdAt],
      );
    },

    async deletePlayer(id, { withStats }) {
      await db.withTransactionAsync(async () => {
        if (withStats) await db.runAsync('DELETE FROM shooting_sessions WHERE player_id = ?', [id]);
        else await db.runAsync('UPDATE shooting_sessions SET player_id = NULL WHERE player_id = ?', [id]);
        await db.runAsync('DELETE FROM players WHERE id = ?', [id]);
      });
    },

    async listGames() {
      const rows = await db.getAllAsync<{ meta_json: string }>('SELECT meta_json FROM games ORDER BY created_at DESC');
      return rows.map((r) => JSON.parse(r.meta_json) as GameMeta);
    },

    async getGame(id) {
      const r = await db.getFirstAsync<{ meta_json: string; bundle_json: string }>('SELECT meta_json, bundle_json FROM games WHERE id = ?', [id]);
      return r ? { meta: JSON.parse(r.meta_json) as GameMeta, bundleJson: r.bundle_json } : null;
    },

    async saveGame(meta, bundleJson) {
      await db.runAsync('INSERT OR REPLACE INTO games (id, created_at, meta_json, bundle_json) VALUES (?,?,?,?)', [meta.id, meta.createdAt, JSON.stringify(meta), bundleJson]);
    },

    async deleteGame(id) {
      await db.runAsync('DELETE FROM games WHERE id = ?', [id]);
    },

    async getSettings() {
      const r = await db.getFirstAsync<{ json: string }>('SELECT json FROM settings WHERE id = 1');
      return { ...DEFAULT_SETTINGS, ...(r ? (JSON.parse(r.json) as Partial<Settings>) : {}) };
    },

    async saveSettings(s) {
      await db.runAsync('INSERT OR REPLACE INTO settings (id, json) VALUES (1, ?)', [JSON.stringify(s)]);
    },

    async eraseAll() {
      await db.execAsync('DELETE FROM shots; DELETE FROM shooting_sessions; DELETE FROM players; DELETE FROM games; DELETE FROM settings;');
    },
  };
}
