"""Realistic synthetic detections from the simulator, for measuring tracking accuracy against ground truth."""
from __future__ import annotations

import random

import numpy as np

from .camera import Camera
from .render import render_background, render_frame
from .sim import Sim
from .types import Detection


def _box(uv: np.ndarray) -> np.ndarray:
    x0, y0 = uv.min(0)
    x1, y1 = uv.max(0)
    p = (x1 - x0) * 0.12
    return np.array([x0 - p, y0 - p * 0.5, x1 + p, y1 + p * 0.5])


def _cover(a: np.ndarray, b: np.ndarray) -> float:
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    return ix * iy / ((a[2] - a[0]) * (a[3] - a[1]))


def synth_frames(sim: Sim, cam: Camera, seed: int = 1, kp_noise: float = 2.5, drop: float = 0.03, occl_drop: float = 0.6):
    """Yield (frame_index, image, detections, truth_ids) where truth_ids[i] is the sim player of detection i."""
    rng = random.Random(seed)
    nrng = np.random.default_rng(seed)
    bg = render_background(cam, sim.court)
    for fi, fr in enumerate(sim.frames):
        img = render_frame(sim, cam, bg, fr)
        proj = {}
        for pid, j in fr.joints.items():
            uv, z = cam.project(j)
            proj[pid] = (uv, float(z.mean()), _box(uv))
        dets, truth = [], []
        for pid, (uv, z, box) in proj.items():
            cover = max((_cover(box, b) for q, (_, zq, b) in proj.items() if q != pid and zq < z), default=0.0)
            if rng.random() < drop or (cover > 0.55 and rng.random() < occl_drop):
                continue
            kps = np.zeros((17, 3))
            kps[:, :2] = uv[:17] + nrng.normal(0, kp_noise, (17, 2))
            kps[:, 2] = 0.9 if cover < 0.35 else 0.35
            jit = nrng.normal(0, 2.0, 4)
            dets.append(Detection(box=box + jit, kps=kps, conf=0.85 - 0.3 * cover))
            truth.append(pid)
        yield fi, img, dets, truth
