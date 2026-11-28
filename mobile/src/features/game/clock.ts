import { create } from 'zustand';

/** Playback position shared by the video stage (writes every frame) and the HUD (reads throttled). */
export const usePlayback = create<{ ms: number; playing: boolean; set: (ms: number) => void; setPlaying: (p: boolean) => void }>((set) => ({
  ms: 0,
  playing: false,
  set: (ms) => set({ ms }),
  setPlaying: (playing) => set({ playing }),
}));

/** Current time rounded down to `stepMs`, so subscribers re-render at most that often. */
export function usePlaybackMs(stepMs: number) {
  return usePlayback((s) => Math.floor(s.ms / stepMs) * stepMs);
}
