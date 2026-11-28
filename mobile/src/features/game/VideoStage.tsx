/** Video with the tracking overlay on top. Tap a player to focus them; tap empty floor to play/pause. */
import { useEffect, useState } from 'react';
import { Animated, Pressable, View, type GestureResponderEvent } from 'react-native';
import { VideoView, type VideoPlayer } from 'expo-video';
import { colors, radius } from '@/design';
import { localPoint } from '@/design/touch';
import { hitTest } from '@/domain/game/playback';
import type { GameBundle } from '@/domain/game/types';
import { usePlayback } from './clock';
import { currentSamples, Overlay, type OverlayToggles } from './Overlay';

export function VideoStage({ game, player, width, focusId, toggles, follow, hidden, onSelect }: { game: GameBundle; player: VideoPlayer; width: number; focusId: string | null; toggles: OverlayToggles; follow: boolean; hidden?: boolean; onSelect: (id: string | null) => void }) {
  const height = (width * game.video.height) / game.video.width;

  // Follow cam: ease the zoom and centre toward the focused player every frame (no React re-render).
  const [anim] = useState(() => ({ scale: new Animated.Value(1), tx: new Animated.Value(0), ty: new Animated.Value(0) }));
  useEffect(() => {
    let raf = 0;
    let s = 1;
    let cx = 0.5;
    let cy = 0.5;
    const loop = () => {
      const ms = usePlayback.getState().ms;
      const target = follow && focusId ? currentSamples(game, ms).find((x) => x.playerId === focusId)?.s : undefined;
      const ts = target ? 2.2 : 1;
      let tx = 0.5;
      let ty = 0.5;
      if (target) {
        tx = target.box[0];
        ty = target.box[1] + target.box[3] * 0.1;
      }
      s += (ts - s) * 0.08;
      cx += (tx - cx) * 0.1;
      cy += (ty - cy) * 0.1;
      // keep the frame filled: the visible window can't leave the video
      const half = 0.5 / s;
      const px = Math.min(1 - half, Math.max(half, cx));
      const py = Math.min(1 - half, Math.max(half, cy));
      anim.scale.setValue(s);
      anim.tx.setValue((0.5 - px) * width);
      anim.ty.setValue((0.5 - py) * height);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [anim, follow, focusId, game, width, height]);

  const onPress = (e: GestureResponderEvent) => {
    const pt = localPoint(e);
    if (!pt) return;
    const hit = hitTest(currentSamples(game, usePlayback.getState().ms), { x: pt.x / width, y: pt.y / height });
    if (hit) onSelect(hit === focusId ? null : hit);
    else if (player.playing) player.pause();
    else player.play();
  };

  return (
    <View style={hidden ? { width: 1, height: 1, opacity: 0, position: 'absolute' } : { width, height, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: '#000' }}>
      <Animated.View style={{ width, height, transform: [{ scale: anim.scale }, { translateX: anim.tx }, { translateY: anim.ty }] }}>
        <VideoView player={player} style={{ width, height }} contentFit="contain" nativeControls={false} />
        <Pressable onPress={onPress} style={{ position: 'absolute', inset: 0 }} accessibilityLabel="Game video. Tap a player to follow them.">
          <Overlay game={game} width={width} height={height} focusId={focusId} toggles={toggles} />
        </Pressable>
      </Animated.View>
      <View pointerEvents="none" style={{ position: 'absolute', inset: 0, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line }} />
    </View>
  );
}
