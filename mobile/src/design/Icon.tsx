/** Simple line icons, 1.5px stroke, white. */
import Svg, { Circle, Line, Path, Polyline, Rect } from 'react-native-svg';
import { colors, strokes } from './tokens';

export type IconName = 'games' | 'shoot' | 'roster' | 'me' | 'plus' | 'minus' | 'clock' | 'stairs' | 'route' | 'spots' | 'sliders' | 'flame' | 'line' | 'close' | 'back' | 'pause' | 'play' | 'stop' | 'camera' | 'upload' | 'record' | 'undo' | 'mic' | 'speaker' | 'share' | 'trash' | 'chevron' | 'check' | 'warning' | 'target';

export function Icon({ name, size = 24, color = colors.text }: { name: IconName; size?: number; color?: string }) {
  const p = { stroke: color, strokeWidth: strokes.icon, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {render(name, p)}
    </Svg>
  );
}

function render(name: IconName, p: Record<string, unknown>) {
  switch (name) {
    case 'games':
      return (
        <>
          <Rect x={3} y={5} width={18} height={14} {...p} />
          <Line x1={12} y1={5} x2={12} y2={19} {...p} />
          <Circle cx={12} cy={12} r={2.5} {...p} />
        </>
      );
    case 'shoot':
      return (
        <>
          <Line x1={6} y1={7} x2={18} y2={7} {...p} />
          <Path d="M8 7 L10 15 L14 15 L16 7" {...p} />
          <Line x1={10} y1={11} x2={14} y2={11} {...p} />
          <Circle cx={12} cy={3} r={1.5} {...p} />
        </>
      );
    case 'roster':
      return (
        <>
          <Circle cx={9} cy={8} r={3} {...p} />
          <Path d="M3 20 C3 15 15 15 15 20" {...p} />
          <Circle cx={17} cy={9} r={2.2} {...p} />
          <Path d="M16 14 C19 14 21 16 21 19" {...p} />
        </>
      );
    case 'me':
      return (
        <>
          <Circle cx={12} cy={8} r={4} {...p} />
          <Path d="M4 21 C4 15 20 15 20 21" {...p} />
        </>
      );
    case 'plus':
      return (
        <>
          <Line x1={12} y1={4} x2={12} y2={20} {...p} />
          <Line x1={4} y1={12} x2={20} y2={12} {...p} />
        </>
      );
    case 'minus':
      return <Line x1={5} y1={12} x2={19} y2={12} {...p} />;
    case 'clock':
      return (
        <>
          <Circle cx={12} cy={13} r={8} {...p} />
          <Polyline points="12,9 12,13 15,15" {...p} />
          <Line x1={9} y1={2.5} x2={15} y2={2.5} {...p} />
        </>
      );
    case 'stairs':
      return <Polyline points="3,20 8,20 8,15 13,15 13,10 18,10 18,5 21,5" {...p} />;
    case 'route':
      return (
        <>
          <Circle cx={5} cy={18} r={2} {...p} />
          <Circle cx={19} cy={6} r={2} {...p} />
          <Path d="M7 18 H14 C17 18 17 13 14 13 H10 C7 13 7 6 10 6 H17" {...p} />
        </>
      );
    case 'spots':
      return (
        <>
          <Circle cx={4} cy={8} r={1.6} {...p} />
          <Circle cx={7.5} cy={15} r={1.6} {...p} />
          <Circle cx={12} cy={18.5} r={1.6} {...p} />
          <Circle cx={16.5} cy={15} r={1.6} {...p} />
          <Circle cx={20} cy={8} r={1.6} {...p} />
          <Circle cx={12} cy={5} r={2} {...p} />
        </>
      );
    case 'sliders':
      return (
        <>
          <Line x1={4} y1={7} x2={20} y2={7} {...p} />
          <Line x1={4} y1={17} x2={20} y2={17} {...p} />
          <Circle cx={9} cy={7} r={2.2} {...p} />
          <Circle cx={15} cy={17} r={2.2} {...p} />
        </>
      );
    case 'flame':
      return <Path d="M12 21 C7.5 21 5 18 5 14.5 C5 10.5 8.5 8.5 9 4.5 C11.5 6 12.5 8 12.5 10 C13.5 9 14 8 14 7 C17 9 19 11.5 19 14.5 C19 18 16.5 21 12 21 Z" {...p} />;
    case 'line':
      return <Polyline points="3,17 9,11 13,14 21,6" {...p} />;
    case 'close':
      return (
        <>
          <Line x1={5} y1={5} x2={19} y2={19} {...p} />
          <Line x1={19} y1={5} x2={5} y2={19} {...p} />
        </>
      );
    case 'back':
      return <Polyline points="15,4 7,12 15,20" {...p} />;
    case 'chevron':
      return <Polyline points="9,4 17,12 9,20" {...p} />;
    case 'pause':
      return (
        <>
          <Line x1={8} y1={5} x2={8} y2={19} {...p} />
          <Line x1={16} y1={5} x2={16} y2={19} {...p} />
        </>
      );
    case 'play':
      return <Path d="M7 4 L19 12 L7 20 Z" {...p} />;
    case 'stop':
      return <Rect x={6} y={6} width={12} height={12} {...p} />;
    case 'camera':
      return (
        <>
          <Rect x={3} y={7} width={18} height={13} {...p} />
          <Path d="M8 7 L9.5 4 L14.5 4 L16 7" {...p} />
          <Circle cx={12} cy={13} r={3.5} {...p} />
        </>
      );
    case 'upload':
      return (
        <>
          <Polyline points="7,9 12,4 17,9" {...p} />
          <Line x1={12} y1={4} x2={12} y2={16} {...p} />
          <Polyline points="4,16 4,20 20,20 20,16" {...p} />
        </>
      );
    case 'record':
      return (
        <>
          <Circle cx={12} cy={12} r={8} {...p} />
          <Circle cx={12} cy={12} r={3.5} {...p} />
        </>
      );
    case 'undo':
      return (
        <>
          <Polyline points="8,5 4,9 8,13" {...p} />
          <Path d="M4 9 H14 C18 9 20 12 20 15 C20 18 18 20 14 20 H9" {...p} />
        </>
      );
    case 'mic':
      return (
        <>
          <Rect x={9} y={3} width={6} height={11} {...p} />
          <Path d="M5 11 C5 19 19 19 19 11" {...p} />
          <Line x1={12} y1={18} x2={12} y2={21} {...p} />
        </>
      );
    case 'speaker':
      return (
        <>
          <Path d="M4 9 H8 L13 5 V19 L8 15 H4 Z" {...p} />
          <Path d="M16 9 C18 10.5 18 13.5 16 15" {...p} />
          <Path d="M18.5 6.5 C22 9.5 22 14.5 18.5 17.5" {...p} />
        </>
      );
    case 'share':
      return (
        <>
          <Polyline points="8,7 12,3 16,7" {...p} />
          <Line x1={12} y1={3} x2={12} y2={15} {...p} />
          <Polyline points="6,11 4,11 4,21 20,21 20,11 18,11" {...p} />
        </>
      );
    case 'trash':
      return (
        <>
          <Line x1={4} y1={6} x2={20} y2={6} {...p} />
          <Path d="M6 6 L7 21 H17 L18 6" {...p} />
          <Path d="M9 6 V3 H15 V6" {...p} />
        </>
      );
    case 'check':
      return <Polyline points="4,12 10,18 20,6" {...p} />;
    case 'warning':
      return (
        <>
          <Path d="M12 3 L22 20 H2 Z" {...p} />
          <Line x1={12} y1={9} x2={12} y2={14} {...p} />
          <Line x1={12} y1={16.5} x2={12} y2={17.5} {...p} />
        </>
      );
    case 'target':
      return (
        <>
          <Circle cx={12} cy={12} r={8} {...p} />
          <Circle cx={12} cy={12} r={4} {...p} />
          <Line x1={12} y1={1} x2={12} y2={5} {...p} />
          <Line x1={12} y1={19} x2={12} y2={23} {...p} />
        </>
      );
  }
}
