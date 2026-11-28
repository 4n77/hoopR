import { useCallback, useState } from 'react';
import { Platform } from 'react-native';
import { useFocusEffect } from 'expo-router';
import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import type { VideoSource } from 'expo-video';
import { normalizeBundle } from '../domain/game/normalize';
import { boxScore } from '../domain/game/stats';
import type { GameBundle } from '../domain/game/types';
import { uid } from '../domain/player';
import { store } from '../data/store';
import type { GameMeta } from '../data/types';
import { loadSampleGame, SAMPLE_GAME_ID } from '../features/game/sample';
import { useApp } from './app';

export function metaFor(game: GameBundle, videoUri: string | null): GameMeta {
  const bs = boxScore(game);
  return {
    id: game.id,
    title: game.title,
    createdAt: game.createdAt || Date.now(),
    videoUri,
    score: bs.score,
    teams: { A: game.teams[0].name, B: game.teams[1].name },
  };
}

export function sampleMeta(): GameMeta {
  const { game } = loadSampleGame();
  return { ...metaFor(game, null), createdAt: 0 };
}

export function useGames() {
  const revision = useApp((s) => s.revision);
  const [games, setGames] = useState<GameMeta[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      store.listGames().then((g) => alive && setGames(g));
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [revision]),
  );
  return games;
}

export function useGame(id: string | undefined): { game: GameBundle; video: VideoSource } | null | undefined {
  const [data, setData] = useState<{ game: GameBundle; video: VideoSource } | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (!id) return;
      if (id === SAMPLE_GAME_ID) {
        const s = loadSampleGame();
        setData({ game: s.game, video: s.video });
        return;
      }
      store
        .getGame(id)
        .then((g) => {
          if (!alive) return;
          if (!g) return setData(null);
          setData({ game: normalizeBundle(JSON.parse(g.bundleJson)), video: g.meta.videoUri });
        })
        .catch(() => alive && setData(null));
      return () => {
        alive = false;
      };
    }, [id]),
  );
  return data;
}

async function readText(asset: DocumentPicker.DocumentPickerAsset): Promise<string> {
  if (Platform.OS === 'web' && asset.file) return asset.file.text();
  return new File(asset.uri).text();
}

/** Import a processed game: the bundle JSON from the pipeline, then (optionally) its video. */
export async function importGame(): Promise<{ id: string } | { error: string } | null> {
  const picked = await DocumentPicker.getDocumentAsync({ type: ['application/json', '*/*'], copyToCacheDirectory: true });
  if (picked.canceled || !picked.assets[0]) return null;
  let game: GameBundle;
  let raw: string;
  const a = picked.assets[0];
  if ((a.mimeType ?? '').startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(a.name ?? '')) {
    return { error: 'That’s a video. Import takes a processed game file (.json). Video upload and processing isn’t live yet.' };
  }
  try {
    raw = await readText(picked.assets[0]);
    game = normalizeBundle(JSON.parse(raw));
  } catch {
    return { error: 'That file isn’t a RUNBACK game file (.json from the game pipeline).' };
  }
  let videoUri: string | null = null;
  const vid = await DocumentPicker.getDocumentAsync({ type: ['video/*'], copyToCacheDirectory: true });
  if (!vid.canceled && vid.assets[0]) {
    const a = vid.assets[0];
    if (Platform.OS === 'web') {
      videoUri = a.uri;
    } else {
      const dest = new File(Paths.document, `game-${game.id || uid()}.mp4`);
      if (dest.exists) dest.delete();
      new File(a.uri).copy(dest);
      videoUri = dest.uri;
    }
  }
  const id = game.id && game.id !== SAMPLE_GAME_ID ? game.id : uid();
  game = { ...game, id };
  await store.saveGame(metaFor(game, videoUri), raw.replace(/"id":"[^"]*"/, `"id":"${id}"`));
  useApp.getState().bump();
  return { id };
}

export async function deleteGame(id: string) {
  const g = await store.getGame(id);
  if (g?.meta.videoUri && Platform.OS !== 'web') {
    try {
      const f = new File(g.meta.videoUri);
      if (f.exists) f.delete();
    } catch {
      // already gone
    }
  }
  await store.deleteGame(id);
  useApp.getState().bump();
}

/** Persist review decisions. Gaps are stored as null in JSON, as the pipeline writes them. */
export async function saveReviewedGame(game: GameBundle) {
  const g = await store.getGame(game.id);
  if (!g) return;
  const json = JSON.stringify(game, (_, v) => (typeof v === 'number' && Number.isNaN(v) ? null : v));
  await store.saveGame(metaFor(game, g.meta.videoUri), json);
  useApp.getState().bump();
}
