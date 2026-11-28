import type { GameBundle } from './types';

const num = (a: (number | null)[] | undefined) => (a ?? []).map((v) => (v == null ? NaN : v));

/** JSON can't carry NaN, so bundles store gaps as null. Convert back and validate the shape. */
export function normalizeBundle(raw: unknown): GameBundle {
  const g = raw as GameBundle & { tracks: { box: (number | null)[]; kp: (number | null)[]; court: (number | null)[]; idConf: (number | null)[] }[] };
  if (!g || g.version !== 1 || !Array.isArray(g.players) || !Array.isArray(g.tracks) || !Array.isArray(g.events)) {
    throw new Error('Not a RUNBACK game file');
  }
  return {
    ...g,
    tracks: g.tracks.map((t) => ({ ...t, box: num(t.box), kp: num(t.kp), court: num(t.court), idConf: num(t.idConf).map((v) => (Number.isNaN(v) ? 1 : v)) })),
    ball: g.ball ? { ...g.ball, xy: num(g.ball.xy as (number | null)[]) } : null,
  };
}
