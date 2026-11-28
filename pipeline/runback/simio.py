"""Build event-detection inputs from the simulator (ground-truth tracks + noisy ball), for testing."""
from __future__ import annotations

import numpy as np

from .camera import Camera
from .events import PlayerSeries, Rim
from .sim import Sim


def rim_in_image(cam: Camera, sim: Sim) -> Rim:
    c = sim.court
    uv, _ = cam.project(np.array([[0, c.ring_y, c.ring_h], [-c.ring_d / 2, c.ring_y, c.ring_h], [c.ring_d / 2, c.ring_y, c.ring_h]]))
    return Rim(float(uv[0, 0]), float(uv[0, 1]), float(np.linalg.norm(uv[2] - uv[1]) / 2))


def truth_series(sim: Sim, cam: Camera, seed: int = 0, ball_drop: float = 0.05, ball_noise: float = 1.5, kp_noise: float = 2.0):
    rng = np.random.default_rng(seed)
    n = len(sim.frames)
    players = []
    for pid, p in sim.players.items():
        box = np.zeros((n, 4))
        kps = np.zeros((n, 17, 3))
        court = np.zeros((n, 2))
        for f, fr in enumerate(sim.frames):
            uv, _ = cam.project(fr.joints[pid])
            box[f] = [*uv.min(0), *uv.max(0)]
            kps[f, :, :2] = uv[:17] + rng.normal(0, kp_noise, (17, 2))
            kps[f, :, 2] = 0.9
            court[f] = fr.feet[pid]
        players.append(PlayerSeries(pid, p.team, box, kps, court, np.ones(n)))
    ball = np.zeros((n, 2))
    size = np.zeros(n)
    for f, fr in enumerate(sim.frames):
        uv, z = cam.project(fr.ball[None, :])
        ball[f] = uv[0] + rng.normal(0, ball_noise, 2)
        # apparent width as a detector box would measure it, ~6% noise
        X = fr.ball
        v = np.cross(X - cam.pos, [0, 0, 1.0])
        v = v / np.linalg.norm(v) * 0.12
        e, _ = cam.project(np.array([X + v, X - v]))
        size[f] = np.linalg.norm(e[0] - e[1]) * rng.normal(1.0, 0.06)
        if rng.random() < ball_drop:
            ball[f] = np.nan
            size[f] = np.nan
    return players, ball, size, rim_in_image(cam, sim)
