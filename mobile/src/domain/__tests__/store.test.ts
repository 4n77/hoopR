import { createMemoryStore } from '../../data/memoryStore';
import { newPlayer } from '../player';
import type { ShootingSession, Shot } from '../shooting/types';

function kv() {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
}

const session = (id: string, playerId: string | null): ShootingSession => ({
  id, playerId, drill: { mode: 'FREE' }, startedAt: 1, endedAt: 2, durationMs: 1, location: null, court: 'FIBA', unit: 'm', calibration: null, made: 1, attempts: 1, completed: false,
});
const shot = (sessionId: string): Shot => ({ id: `${sessionId}-1`, sessionId, seq: 1, timestamp: 1, made: true, location: null, source: 'MANUAL', confidence: 1, spotIndex: null, edited: false });

describe('local store', () => {
  it('persists and reloads', async () => {
    const storage = kv();
    const a = createMemoryStore(storage);
    await a.init();
    await a.saveShootingSession(session('s1', null), [shot('s1')]);
    const b = createMemoryStore(storage);
    await b.init();
    expect((await b.getShootingSession('s1'))?.shots).toHaveLength(1);
  });

  it('deleting a player keeps or removes their stats', async () => {
    const st = createMemoryStore(null);
    await st.init();
    const p = newPlayer({ name: 'Sam' });
    await st.upsertPlayer(p);
    await st.saveShootingSession(session('s1', p.id), [shot('s1')]);
    await st.saveShootingSession(session('s2', p.id), [shot('s2')]);
    await st.deletePlayer(p.id, { withStats: false });
    expect((await st.listShootingSessions()).map((s) => s.session.playerId)).toEqual([null, null]);
    const q = newPlayer({ name: 'Kim' });
    await st.upsertPlayer(q);
    await st.saveShootingSession(session('s3', q.id), [shot('s3')]);
    await st.deletePlayer(q.id, { withStats: true });
    expect(await st.getShootingSession('s3')).toBeNull();
    expect(await st.getPlayer(q.id)).toBeNull();
  });
});
