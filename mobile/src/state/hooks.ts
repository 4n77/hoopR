import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { store } from '../data/store';
import type { SessionWithShots } from '../data/types';
import { useApp } from './app';

/** Loads shooting sessions whenever the screen gains focus or data changes. */
export function useShootingSessions(playerId?: string | null) {
  const revision = useApp((s) => s.revision);
  const [data, setData] = useState<SessionWithShots[] | null>(null);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      store.listShootingSessions(playerId === undefined ? undefined : { playerId }).then((d) => alive && setData(d));
      return () => {
        alive = false;
      };
      // `revision` is a deliberate refetch trigger after edits elsewhere.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playerId, revision]),
  );
  return data;
}

export function useShootingSession(id: string | undefined) {
  const revision = useApp((s) => s.revision);
  const [data, setData] = useState<SessionWithShots | null | undefined>(undefined);
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      if (id) store.getShootingSession(id).then((d) => alive && setData(d));
      return () => {
        alive = false;
      };
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [id, revision]),
  );
  return data;
}
