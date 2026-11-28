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


def camera_from_homography(Hn: np.ndarray, w: int, h: int) -> np.ndarray | None:
    """
    Recover the full 3x4 projection (court metres -> pixels) from the floor homography, assuming
    square pixels and a centred principal point. Lets us measure vertical things (player height)
    from a calibration that only knows the floor.
    """
    H = np.diag([w, h, 1.0]) @ Hn
    c = np.array([[1, 0, -w / 2], [0, 1, -h / 2], [0, 0, 1.0]])
    A = c @ H  # = diag(f, f, 1) [r1 r2 t] up to scale
    h1, h2 = A[:, 0], A[:, 1]
    # r1 . r2 = 0  ->  (h11 h12 + h21 h22) / f^2 + h31 h32 = 0
    num = -(h1[0] * h2[0] + h1[1] * h2[1])
    den = h1[2] * h2[2]
    if abs(den) < 1e-12 or num / den <= 0:
        return None
    f = float(np.sqrt(num / den))
    Kinv = np.diag([1 / f, 1 / f, 1.0])
    r1, r2, t = Kinv @ h1, Kinv @ h2, Kinv @ A[:, 2]
    lam = 2.0 / (np.linalg.norm(r1) + np.linalg.norm(r2))
    r1, r2, t = r1 * lam, r2 * lam, t * lam
    r3 = np.cross(r1, r2)
    K = np.array([[f, 0, w / 2], [0, f, h / 2], [0, 0, 1.0]])
    P = K @ np.column_stack([r1, r2, r3, t])
    # the camera is above the floor: a point 1m up should project above its foot point
    up = P @ np.array([0, 5, 1, 1.0])
    base = P @ np.array([0, 5, 0, 1.0])
    if up[1] / up[2] > base[1] / base[2]:
        P = K @ np.column_stack([r1, r2, -r3, t])
    return P


def pixels_per_metre_up(P: np.ndarray, x: float, y: float) -> float:
    a = P @ np.array([x, y, 0.0, 1.0])
    b = P @ np.array([x, y, 1.0, 1.0])
    return float(np.linalg.norm(a[:2] / a[2] - b[:2] / b[2]))


def camera_centre(P: np.ndarray) -> np.ndarray:
    M, p4 = P[:, :3], P[:, 3]
    return -np.linalg.solve(M, p4)


def sphere_diameter_px(P: np.ndarray, x: float, y: float, z: float, d: float = 0.24) -> float:
    """Apparent width in pixels of a ball of diameter d centred at (x, y, z) metres."""
    X = np.array([x, y, z])
    ray = X - camera_centre(P)
    u = np.cross(ray, [0, 0, 1.0])
    n = np.linalg.norm(u)
    if n < 1e-9:
        return float("nan")
    u = u / n * d / 2
    a = P @ np.append(X + u, 1.0)
    b = P @ np.append(X - u, 1.0)
    return float(np.linalg.norm(a[:2] / a[2] - b[:2] / b[2]))
