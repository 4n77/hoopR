import type { GestureResponderEvent } from 'react-native';

/** Touch position relative to the pressed view. Falls back to DOM offsets on web. Null if unknown. */
export function localPoint(e: GestureResponderEvent): { x: number; y: number } | null {
  const ne = e.nativeEvent as GestureResponderEvent['nativeEvent'] & { offsetX?: number; offsetY?: number };
  const x = Number.isFinite(ne.locationX) ? ne.locationX : ne.offsetX;
  const y = Number.isFinite(ne.locationY) ? ne.locationY : ne.offsetY;
  return Number.isFinite(x) && Number.isFinite(y) ? { x: x as number, y: y as number } : null;
}
