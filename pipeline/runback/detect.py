"""Real detectors: YOLO pose for players (box + 17 keypoints) and a ball detector."""
from __future__ import annotations

import numpy as np

from .types import Detection


class PoseDetector:
    """People with keypoints. `yolo11m-pose` is a good default on a GPU worker; `n` for CPU tests."""

    def __init__(self, weights: str = "yolo11m-pose.pt", conf: float = 0.35, imgsz: int = 1280, device: str | None = None):
        from ultralytics import YOLO

        self.model = YOLO(weights)
        self.conf, self.imgsz, self.device = conf, imgsz, device

    def __call__(self, frame: np.ndarray) -> list[Detection]:
        res = self.model.predict(frame, conf=self.conf, imgsz=self.imgsz, classes=[0], verbose=False, device=self.device)[0]
        out = []
        if res.boxes is None:
            return out
        boxes = res.boxes.xyxy.cpu().numpy()
        confs = res.boxes.conf.cpu().numpy()
        kps = res.keypoints.data.cpu().numpy() if res.keypoints is not None else None
        for i in range(len(boxes)):
            out.append(Detection(box=boxes[i].astype(float), kps=kps[i].astype(float) if kps is not None else None, conf=float(confs[i])))
        return out


class BallDetector:
    """
    Basketball centre + apparent width (px). Uses COCO 'sports ball' by default; a model fine-tuned
    on basketball footage (same training kit as ml/solo-detector) is much better on fast, blurred balls.
    """

    def __init__(self, weights: str = "yolo11m.pt", conf: float = 0.2, imgsz: int = 1280, cls: int = 32, device: str | None = None):
        from ultralytics import YOLO

        self.model = YOLO(weights)
        self.conf, self.imgsz, self.cls, self.device = conf, imgsz, cls, device
        self.last: np.ndarray | None = None

    def __call__(self, frame: np.ndarray) -> tuple[np.ndarray | None, float]:
        res = self.model.predict(frame, conf=self.conf, imgsz=self.imgsz, classes=[self.cls], verbose=False, device=self.device)[0]
        if res.boxes is None or len(res.boxes) == 0:
            return None, float("nan")
        b = res.boxes.xyxy.cpu().numpy()
        c = res.boxes.conf.cpu().numpy()
        centres = (b[:, :2] + b[:, 2:]) / 2
        if self.last is not None:
            # prefer the ball near where it was (other courts have balls too)
            score = c - np.linalg.norm(centres - self.last, axis=1) / max(frame.shape[:2])
        else:
            score = c
        i = int(np.argmax(score))
        self.last = centres[i]
        return centres[i], float(b[i, 2] - b[i, 0])
