/**
 * In-memory store with optional persistence through a string KV (localStorage on web).
 * Used on web and in tests. Native uses SQLite (see sqliteStore.ts).
 */
import type { Player } from '../domain/player';
import type { ShootingSession, Shot } from '../domain/shooting/types';
import { DEFAULT_SETTINGS, type GameMeta, type LocalStore, type SessionWithShots, type Settings } from './types';

interface KV {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

interface State {
  sessions: Record<string, SessionWithShots>;
  players: Record<string, Player>;
  settings: Settings;
  games?: Record<string, { meta: GameMeta; bundleJson: string }>;
}

const KEY = 'runback.v1';

export function createMemoryStore(kv?: KV | null): LocalStore {
  let state: State = { sessions: {}, players: {}, settings: DEFAULT_SETTINGS };
  const persist = () => kv?.setItem(KEY, JSON.stringify(state));
  const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

  return {
    async init() {
      const raw = kv?.getItem(KEY);
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as State;
          state = { ...state, ...parsed, settings: { ...DEFAULT_SETTINGS, ...parsed.settings } };
        } catch {
          // corrupt storage: start fresh rather than crash
        }
      }
    },
    async saveShootingSession(session: ShootingSession, shots: Shot[]) {
      state.sessions[session.id] = clone({ session, shots: [...shots].sort((a, b) => a.seq - b.seq) });
      persist();
    },
    async getShootingSession(id) {
      const s = state.sessions[id];
      return s ? clone(s) : null;
    },
    async listShootingSessions(opts) {
      return Object.values(state.sessions)
        .filter((s) => opts?.playerId === undefined || s.session.playerId === opts.playerId)
        .sort((a, b) => b.session.startedAt - a.session.startedAt)
        .map(clone);
    },
    async deleteShootingSession(id) {
      delete state.sessions[id];
      persist();
    },
    async listPlayers() {
      return Object.values(state.players)
        .sort((a, b) => a.name.localeCompare(b.name))
        .map(clone);
    },
    async getPlayer(id) {
      return state.players[id] ? clone(state.players[id]) : null;
    },
    async upsertPlayer(p) {
      state.players[p.id] = clone(p);
      persist();
    },
    async deletePlayer(id, { withStats }) {
      delete state.players[id];
      for (const [sid, s] of Object.entries(state.sessions)) {
        if (s.session.playerId !== id) continue;
        if (withStats) delete state.sessions[sid];
        else s.session.playerId = null;
      }
      persist();
    },
    async listGames() {
      return Object.values(state.games ?? {})
        .map((g) => clone(g.meta))
        .sort((a, b) => b.createdAt - a.createdAt);
    },
    async getGame(id) {
      const g = state.games?.[id];
      return g ? clone(g) : null;
    },
    async saveGame(meta, bundleJson) {
      state.games = { ...(state.games ?? {}), [meta.id]: { meta: clone(meta), bundleJson } };
      try {
        persist();
      } catch {
        // browser storage full: keep the game for this session only
      }
    },
    async deleteGame(id) {
      if (state.games) delete state.games[id];
      persist();
    },
    async getSettings() {
      return { ...state.settings };
    },
    async saveSettings(s) {
      state.settings = { ...s };
      persist();
    },
    async eraseAll() {
      state = { sessions: {}, players: {}, settings: DEFAULT_SETTINGS };
      kv?.removeItem(KEY);
    },
  };
}
