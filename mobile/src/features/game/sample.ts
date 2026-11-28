import { normalizeBundle } from '@/domain/game/normalize';
import type { GameBundle } from '@/domain/game/types';

export const SAMPLE_GAME_ID = 'sample-3v3';

let cached: GameBundle | null = null;

/** The bundled sample game: simulated footage and data, labelled as a sample everywhere it shows. */
export function loadSampleGame(): { game: GameBundle; video: number } {
  if (!cached) cached = normalizeBundle(require('../../../assets/sample/sample-game.json'));
  return { game: cached, video: require('../../../assets/sample/sample-game.mp4') };
}
