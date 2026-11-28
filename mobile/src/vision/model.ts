/**
 * On-device detector model (ball / rim / person), YOLO-style, exported to TFLite.
 *
 * The model is NOT committed to the repo. Train and export it with `ml/solo-detector/`
 * (see ml/README.md), then either:
 *   1. drop it at  assets/models/runback-detector.tflite  and set BUNDLED below to
 *      require('../../assets/models/runback-detector.tflite'), or
 *   2. host it and set EXPO_PUBLIC_DETECTOR_URL at build time.
 *
 * With no model, camera tracking reports "NO DETECTOR" and the HUD falls back to manual logging.
 * It never invents shots.
 */
import type { ModelSource } from 'react-native-fast-tflite';

const BUNDLED: number | null = null;

export const DETECTOR_SOURCE: ModelSource | null =
  BUNDLED ?? (process.env.EXPO_PUBLIC_DETECTOR_URL ? { url: process.env.EXPO_PUBLIC_DETECTOR_URL } : null);
