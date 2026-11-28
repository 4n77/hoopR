import { courtFor, type Point } from '../domain/court';
import { replayDrill } from '../domain/shooting/drills';
import { locateShot } from '../domain/shooting/summary';
import type { Shot } from '../domain/shooting/types';
import { store } from '../data/store';
import type { SessionWithShots } from '../data/types';
import { useApp } from './app';

/** Edits a saved session's shots and re-saves it. Totals and drill completion are recomputed. */
export async function editSavedShots(data: SessionWithShots, edit: (shots: Shot[]) => Shot[]): Promise<SessionWithShots> {
  const shots = edit(data.shots).map((s, i) => ({ ...s, seq: i + 1 }));
  const court = courtFor(data.session.court);
  const drill = replayDrill(data.session.drill, court, shots);
  const session = {
    ...data.session,
    made: shots.filter((s) => s.made).length,
    attempts: shots.length,
    completed: data.session.drill.mode === 'TIMED' ? data.session.completed : drill.complete,
  };
  await store.saveShootingSession(session, shots);
  useApp.getState().bump();
  return { session, shots };
}

export const flipShot = (data: SessionWithShots, id: string) =>
  editSavedShots(data, (shots) => shots.map((s) => (s.id === id ? { ...s, made: !s.made, edited: true, confidence: 1 } : s)));

export const deleteShot = (data: SessionWithShots, id: string) => editSavedShots(data, (shots) => shots.filter((s) => s.id !== id));

export const moveShot = (data: SessionWithShots, id: string, p: Point) =>
  editSavedShots(data, (shots) => shots.map((s) => (s.id === id ? { ...s, location: locateShot(courtFor(data.session.court), p), edited: true } : s)));
