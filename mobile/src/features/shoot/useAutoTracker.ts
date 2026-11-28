/** Glue between camera detections, the ShotTracker and the live session. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { courtFor } from '@/domain/court';
import { locateFromImage } from '@/domain/shooting/summary';
import { ShotTracker, type ShotEvent } from '@/domain/shooting/tracker';
import type { ShotLocation, SoloCalibration } from '@/domain/shooting/types';
import type { FrameDetections } from '@/vision/types';
import { useLatest } from '@/state/useLatest';

export interface TrackerHealth {
  /** Frames per second reaching the tracker. */
  fps: number;
  ringSeen: boolean;
  ballSeen: boolean;
  /** Detected rim has drifted well away from the calibrated ring: the phone probably moved. */
  cameraMoved: boolean;
}

export function useAutoTracker(calibration: SoloCalibration | null, enabled: boolean, onShot: (e: ShotEvent, location: ShotLocation | null) => void) {
  const tracker = useRef<ShotTracker | null>(null);
  const handler = useLatest(onShot);
  const stats = useRef({ frames: 0, lastRing: 0, lastBall: 0, drift: 0, since: 0 });
  const [health, setHealth] = useState<TrackerHealth>({ fps: 0, ringSeen: false, ballSeen: false, cameraMoved: false });

  useEffect(() => {
    tracker.current = calibration
      ? new ShotTracker({ rim: { cx: calibration.ringImage.x, cy: calibration.ringImage.y, halfWidth: calibration.ringRadiusImage } })
      : null;
  }, [calibration]);

  // Publish health twice a second (not per frame) to keep renders cheap.
  useEffect(() => {
    if (!enabled) return;
    stats.current.since = Date.now();
    const id = setInterval(() => {
      const s = stats.current;
      const now = Date.now();
      const secs = (now - s.since) / 1000;
      setHealth({
        fps: secs > 0 ? Math.round(s.frames / secs) : 0,
        ringSeen: now - s.lastRing < 3000,
        ballSeen: now - s.lastBall < 5000,
        cameraMoved: s.drift > 45,
      });
      s.frames = 0;
      s.since = now;
    }, 500);
    return () => clearInterval(id);
  }, [enabled]);

  const onDetections = useCallback(
    (f: FrameDetections) => {
      const tr = tracker.current;
      if (!enabled || !tr || !calibration) return;
      const s = stats.current;
      const now = Date.now();
      s.frames++;
      if (f.detections.some((d) => d.cls === 'ball')) s.lastBall = now;
      const rim = f.detections.find((d) => d.cls === 'rim' && d.score > 0.5);
      if (rim) {
        s.lastRing = now;
        const far = Math.hypot(rim.cx - calibration.ringImage.x, rim.cy - calibration.ringImage.y) > calibration.ringRadiusImage * 4;
        // ~1.5s of consistent drift at 30fps before warning
        s.drift = far ? s.drift + 1 : Math.max(0, s.drift - 2);
      }
      const court = courtFor(calibration.court);
      for (const ev of tr.push(f)) {
        const loc = ev.shooterFeet ? locateFromImage(court, calibration.imageToCourt, ev.shooterFeet) : null;
        // Reject placements that land off the half court (bad homography region / wrong person).
        const sane = loc && Math.abs(loc.courtX) <= court.width / 2 + 1 && loc.courtY >= -1 && loc.courtY <= court.halfLength;
        handler.current(ev, sane ? loc : null);
      }
    },
    [enabled, calibration, handler],
  );

  const reset = useCallback(() => {
    tracker.current?.reset();
    stats.current.drift = 0;
  }, []);

  return { onDetections, health, reset };
}
