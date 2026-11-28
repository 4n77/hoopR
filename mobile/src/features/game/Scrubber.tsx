/** Seek bar with event ticks: green made shots, red misses, grey other plays. Drag or tap to seek. */
import { useState } from 'react';
import { View, type GestureResponderEvent } from 'react-native';
import { Body, colors } from '@/design';
import { formatClock } from '@/domain/units';
import type { GameEvent } from '@/domain/game/types';
import { usePlaybackMs } from './clock';

export function Scrubber({ durationMs, events, focusId, onSeek }: { durationMs: number; events: GameEvent[]; focusId: string | null; onSeek: (ms: number) => void }) {
  const ms = usePlaybackMs(100);
  const [w, setW] = useState(0);
  const [drag, setDrag] = useState<number | null>(null);
  const xOf = (e: GestureResponderEvent) => Math.max(0, Math.min(w, e.nativeEvent.locationX));
  const responder = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => setDrag(xOf(e)),
    onResponderMove: (e: GestureResponderEvent) => setDrag(xOf(e)),
    onResponderRelease: (e: GestureResponderEvent) => {
      onSeek((xOf(e) / Math.max(1, w)) * durationMs);
      setDrag(null);
    },
    onResponderTerminate: () => setDrag(null),
  };

  const shown = drag != null ? (drag / Math.max(1, w)) * durationMs : ms;
  const frac = Math.min(1, shown / Math.max(1, durationMs));
  const ticks = [...events].sort((a, b) => Number(!focusId || a.playerId === focusId) - Number(!focusId || b.playerId === focusId));

  return (
    <View style={{ gap: 4 }}>
      <View {...responder} onLayout={(e) => setW(e.nativeEvent.layout.width)} style={{ height: 28, justifyContent: 'center' }} accessibilityRole="adjustable" accessibilityLabel="Seek">
        <View style={{ height: 4, borderRadius: 2, backgroundColor: colors.lineStrong }} />
        <View style={{ position: 'absolute', left: 0, height: 4, borderRadius: 2, width: frac * w, backgroundColor: colors.brand }} />
        {w > 0 &&
          ticks.map((e) => (
            <View
              key={e.id}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: (e.t / durationMs) * w - 1.5,
                width: 3,
                borderRadius: 1.5,
                backgroundColor: e.type === 'SHOT' ? (e.made ? colors.made : colors.miss) : colors.muted,
                opacity: !focusId || e.playerId === focusId ? 0.95 : 0.22,
                height: !focusId || e.playerId === focusId ? 16 : 10,
                top: !focusId || e.playerId === focusId ? 6 : 9,
              }}
            />
          ))}
        <View pointerEvents="none" style={{ position: 'absolute', left: frac * w - 8, width: 16, height: 16, borderRadius: 8, backgroundColor: '#FFFFFF', borderWidth: 3, borderColor: colors.brand }} />
      </View>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Body size={11} tone="muted">
          {formatClock(shown)}
        </Body>
        <Body size={11} tone="muted">
          {formatClock(durationMs)}
        </Body>
      </View>
    </View>
  );
}
