/**
 * Live camera preview + on-device detection (iOS / Android).
 * Detections are delivered to `onDetections` on the JS thread in normalised, upright frame coords.
 */
import { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Camera, useCameraDevice, useCameraPermission, useFrameOutput } from 'react-native-vision-camera';
import { useTensorflowModel } from 'react-native-fast-tflite';
import { scheduleOnRN } from 'react-native-worklets';
import { Button, colors, Mono, space } from '@/design';
import { useLatest } from '@/state/useLatest';
import { DETECTOR_SOURCE } from './model';
import { letterboxInto } from './preprocess';
import type { FrameDetections } from './types';
import { decodeYolo, RUNBACK_DETECTOR_SPEC, type YoloSpec } from './yolo';

export type DetectorStatus = 'NO_MODEL' | 'LOADING' | 'READY' | 'ERROR';

export const CAMERA_SUPPORTED = true;

interface Props {
  active: boolean;
  /** Run the detector on each frame. Off during calibration to save battery. */
  detect?: boolean;
  onDetections?: (f: FrameDetections) => void;
  onStatus?: (s: DetectorStatus) => void;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

// A source is required by the hook; when no model is configured we point at a dummy URL and never use it.
const NO_MODEL_SOURCE = { url: 'file:///dev/null' };

export function CameraStage({ active, detect = true, onDetections, onStatus, style, children }: Props) {
  const { hasPermission, requestPermission, canRequestPermission } = useCameraPermission();
  const device = useCameraDevice('back');
  const tflite = useTensorflowModel(DETECTOR_SOURCE ?? NO_MODEL_SOURCE, ['core-ml', 'android-gpu']);
  const model = DETECTOR_SOURCE && tflite.state === 'loaded' ? tflite.model : undefined;

  const cb = useLatest(onDetections);
  const deliver = (f: FrameDetections) => cb.current?.(f);

  const status: DetectorStatus = !DETECTOR_SOURCE ? 'NO_MODEL' : tflite.state === 'loaded' ? 'READY' : tflite.state === 'error' ? 'ERROR' : 'LOADING';
  useEffect(() => onStatus?.(status), [status, onStatus]);

  // Work out the model's tensor layout once.
  const spec: YoloSpec | null = (() => {
    if (!model) return null;
    const shape = model.outputs[0]?.shape ?? [];
    const C = RUNBACK_DETECTOR_SPEC.classes.length;
    const channelsFirst = shape[1] === 4 + C;
    const numBoxes = channelsFirst ? shape[2] : shape[1];
    const inShape = model.inputs[0]?.shape ?? [1, 320, 320, 3];
    return { ...RUNBACK_DETECTOR_SPEC, layout: channelsFirst ? 'CN' : 'NC', numBoxes, inputSize: inShape[1] };
  })();
  const inputIsFloat = model ? model.inputs[0]?.dataType === 'float32' : false;
  const runDetector = !!(detect && model && spec);

  const frameOutput = useFrameOutput({
    pixelFormat: 'rgb',
    targetResolution: { width: 1280, height: 720 },
    enablePhysicalBufferRotation: true,
    dropFramesWhileBusy: true,
    onFrame(frame) {
      'worklet';
      if (!runDetector || !model || !spec) {
        frame.dispose();
        return;
      }
      try {
        const fmt = frame.pixelFormat;
        const bgr = fmt === 'rgb-bgra-8-bit';
        const pixels = new Uint8Array(frame.getPixelBuffer());
        const { input, info } = letterboxInto(pixels, frame.width, frame.height, frame.bytesPerRow, bgr, spec.inputSize, inputIsFloat);
        const t = frame.timestamp;
        frame.dispose();
        const outputs = model.runSync([input]);
        const detections = decodeYolo(new Float32Array(outputs[0]), spec, info);
        scheduleOnRN(deliver, { t, detections });
      } catch {
        if (frame.isValid) frame.dispose();
      }
    },
  });

  if (!hasPermission) {
    return (
      <View style={[styles.stage, style, styles.center]}>
        <Mono align="center" style={{ marginBottom: space.md }}>
          CAMERA ACCESS IS NEEDED TO TRACK SHOTS.
        </Mono>
        {canRequestPermission ? (
          <Button label="ALLOW CAMERA" onPress={() => requestPermission()} />
        ) : (
          <Mono tone="secondary" align="center">
            Turn on camera access for RUNBACK in Settings.
          </Mono>
        )}
      </View>
    );
  }
  if (!device) {
    return (
      <View style={[styles.stage, style, styles.center]}>
        <Mono>NO BACK CAMERA FOUND</Mono>
      </View>
    );
  }
  return (
    <View style={[styles.stage, style]}>
      <Camera style={StyleSheet.absoluteFill} device={device} isActive={active} outputs={[frameOutput]} resizeMode="contain" />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  stage: { backgroundColor: colors.black, overflow: 'hidden' },
  center: { alignItems: 'center', justifyContent: 'center', padding: space.lg },
});
