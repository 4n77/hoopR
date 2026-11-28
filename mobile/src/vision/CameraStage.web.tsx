/** Web preview build: no camera pipeline. Solo tracking runs on-device in the iOS / Android app. */
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { colors, Mono, space } from '@/design';
import type { FrameDetections } from './types';

export type DetectorStatus = 'NO_MODEL' | 'LOADING' | 'READY' | 'ERROR';

export const CAMERA_SUPPORTED = false;

export function CameraStage({ style, children }: { active: boolean; detect?: boolean; onDetections?: (f: FrameDetections) => void; onStatus?: (s: DetectorStatus) => void; style?: StyleProp<ViewStyle>; children?: React.ReactNode }) {
  return (
    <View style={[styles.stage, style]}>
      <View style={[StyleSheet.absoluteFill, styles.center]} pointerEvents="none">
        <Mono tone="secondary" align="center">
          CAMERA TRACKING RUNS IN THE iOS / ANDROID APP
        </Mono>
      </View>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.lg },
});
