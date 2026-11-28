"""Pinhole camera used by the simulator and for mapping between the court plane and the image."""
from __future__ import annotations

import numpy as np


class Camera:
    def __init__(self, pos, target, width: int, height: int, fov_deg: float):
        self.w, self.h = width, height
        self.pos = np.asarray(pos, float)
        f = np.asarray(target, float) - self.pos
        f /= np.linalg.norm(f)
        r = np.cross(f, [0, 0, 1.0])
        r /= np.linalg.norm(r)
        u = np.cross(r, f)
        # world -> camera: x right, y down, z forward
        self.R = np.stack([r, -u, f])
        self.t = -self.R @ self.pos
        fx = (width / 2) / np.tan(np.radians(fov_deg) / 2)
        self.K = np.array([[fx, 0, width / 2], [0, fx, height / 2], [0, 0, 1.0]])

    def project(self, pts3: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """(N,3) world points -> (N,2) pixels and (N,) depth."""
        pc = (self.R @ np.asarray(pts3, float).T).T + self.t
        z = pc[:, 2]
        uv = (self.K @ pc.T).T
        return uv[:, :2] / uv[:, 2:3], z

    def floor_homography_normalised(self) -> np.ndarray:
        """3x3 mapping court (x, y) metres on the floor (z=0) -> normalised image (0..1)."""
        H = self.K @ np.column_stack([self.R[:, 0], self.R[:, 1], self.t])
        S = np.diag([1 / self.w, 1 / self.h, 1.0])
        Hn = S @ H
        return Hn / Hn[2, 2]
