import { create } from 'zustand';
import { store } from '../data/store';
import { DEFAULT_SETTINGS, type Settings } from '../data/types';
import type { Player } from '../domain/player';

interface AppState {
  ready: boolean;
  settings: Settings;
  players: Player[];
  /** bump to tell list screens to reload from the store */
  revision: number;
  init(): Promise<void>;
  updateSettings(patch: Partial<Settings>): Promise<void>;
  reloadPlayers(): Promise<void>;
  bump(): void;
}

export const useApp = create<AppState>((set, get) => ({
  ready: false,
  settings: DEFAULT_SETTINGS,
  players: [],
  revision: 0,
  async init() {
    await store.init();
    const [settings, players] = await Promise.all([store.getSettings(), store.listPlayers()]);
    set({ settings, players, ready: true });
  },
  async updateSettings(patch) {
    const settings = { ...get().settings, ...patch };
    set({ settings });
    await store.saveSettings(settings);
  },
  async reloadPlayers() {
    set({ players: await store.listPlayers() });
  },
  bump() {
    set((s) => ({ revision: s.revision + 1 }));
  },
}));
