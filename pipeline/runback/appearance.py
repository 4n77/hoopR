"""Appearance features and team assignment from what players wear."""
from __future__ import annotations

import cv2
import numpy as np
from sklearn.cluster import KMeans

from .types import Detection

L_SH, R_SH, L_HIP, R_HIP, L_KNEE, R_KNEE = 5, 6, 11, 12, 13, 14


# Boxes of people standing in front of the current one; their pixels are excluded from sampling.
_hidden: list[np.ndarray] = []


def set_hidden(boxes: list[np.ndarray]):
    global _hidden
    _hidden = boxes


def _region(img: np.ndarray, pts: np.ndarray) -> np.ndarray | None:
    h, w = img.shape[:2]
    pts = np.round(pts).astype(np.int32)
    x0, y0 = np.clip(pts.min(0), 0, [w - 1, h - 1])
    x1, y1 = np.clip(pts.max(0), 0, [w - 1, h - 1])
    if x1 - x0 < 3 or y1 - y0 < 3:
        return None
    mask = np.zeros((y1 - y0 + 1, x1 - x0 + 1), np.uint8)
    cv2.fillPoly(mask, [pts - [x0, y0]], 255)
    full = int((mask > 0).sum())
    for b in _hidden:
        bx0, by0, bx1, by1 = (np.round(b).astype(int) - [x0, y0, x0, y0]).tolist()
        mask[max(0, by0) : max(0, by1 + 1), max(0, bx0) : max(0, bx1 + 1)] = 0
    if full == 0 or (mask > 0).sum() < max(8, 0.3 * full):
        return None  # mostly hidden: no reliable colour here
    crop = img[y0 : y1 + 1, x0 : x1 + 1]
    return crop[mask > 0]


def _hist(pixels: np.ndarray | None, bins=(8, 4, 4)) -> np.ndarray:
    if pixels is None or len(pixels) < 8:
        return np.zeros(np.prod(bins), np.float32)
    hsv = cv2.cvtColor(pixels.reshape(-1, 1, 3), cv2.COLOR_BGR2HSV).reshape(-1, 3)
    h, _ = np.histogramdd(hsv.astype(np.float32), bins=bins, range=((0, 180), (0, 256), (0, 256)))
    h = h.flatten().astype(np.float32)
    return h / (np.linalg.norm(h) + 1e-6)


def torso_pixels(img: np.ndarray, det: Detection) -> np.ndarray | None:
    k = det.kps
    if k is not None and min(k[L_SH, 2], k[R_SH, 2], k[L_HIP, 2], k[R_HIP, 2]) > 0.3:
        return _region(img, k[[L_SH, R_SH, R_HIP, L_HIP], :2])
    x0, y0, x1, y1 = det.box
    bh = y1 - y0
    pts = np.array([[x0 + (x1 - x0) * 0.25, y0 + bh * 0.2], [x1 - (x1 - x0) * 0.25, y0 + bh * 0.2], [x1 - (x1 - x0) * 0.25, y0 + bh * 0.5], [x0 + (x1 - x0) * 0.25, y0 + bh * 0.5]])
    return _region(img, pts)


def _disc(img: np.ndarray, c: np.ndarray, r: float) -> np.ndarray | None:
    a = np.linspace(0, 2 * np.pi, 10, endpoint=False)
    return _region(img, np.stack([c[0] + r * np.cos(a), c[1] + r * np.sin(a)], 1))


def embed(img: np.ndarray, det: Detection) -> np.ndarray:
    """
    Per-part colour histograms: head (skin / hair), torso (shirt), shorts, lower legs + shoes.
    Teammates share a shirt but rarely everything else, so the non-shirt parts carry identity.
    """
    k = det.kps
    ok = lambda *idx: k is not None and min(k[i, 2] for i in idx) > 0.3  # noqa: E731
    torso = _hist(torso_pixels(img, det))
    shorts = _region(img, k[[L_HIP, R_HIP, R_KNEE, L_KNEE], :2]) if ok(L_HIP, R_HIP, L_KNEE, R_KNEE) else None
    bh = det.box[3] - det.box[1]
    head = _disc(img, k[0, :2] + [0, -bh * 0.02], bh * 0.06) if ok(0) else None
    legs = None
    if ok(L_KNEE, R_KNEE, 15, 16):
        legs = np.concatenate([p for p in (_region(img, np.array([k[L_KNEE, :2] + [-3, 0], k[L_KNEE, :2] + [3, 0], k[15, :2] + [4, 4], k[15, :2] + [-4, 4]])), _region(img, np.array([k[R_KNEE, :2] + [-3, 0], k[R_KNEE, :2] + [3, 0], k[16, :2] + [4, 4], k[16, :2] + [-4, 4]]))) if p is not None] or [np.zeros((0, 3), np.uint8)])
    v = np.concatenate([torso * 0.7, _hist(shorts), _hist(head) * 0.8, _hist(legs if legs is not None and len(legs) else None)])
    return v / (np.linalg.norm(v) + 1e-6)


def mean_color(img: np.ndarray, det: Detection) -> np.ndarray | None:
    px = torso_pixels(img, det)
    if px is None or len(px) < 8:
        return None
    lab = cv2.cvtColor(px.reshape(-1, 1, 3), cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(np.float32)
    return np.median(lab, axis=0)


class TeamModel:
    """Two clusters of shirt colour. Fitted once from early frames, then used as a hard constraint."""

    def __init__(self):
        self.km: KMeans | None = None
        self.separation = 0.0

    def fit(self, colors: list[np.ndarray]) -> "TeamModel":
        X = np.array(colors)
        self.km = KMeans(n_clusters=2, n_init=10, random_state=0).fit(X)
        c = self.km.cluster_centers_
        spread = np.mean([np.linalg.norm(x - c[l]) for x, l in zip(X, self.km.labels_)])
        self.separation = float(np.linalg.norm(c[0] - c[1]) / (spread + 1e-6))
        return self

    @property
    def reliable(self) -> bool:
        """If shirts are too similar, the app asks the user to tap one player per team."""
        return self.separation > 2.5

    def predict(self, color: np.ndarray | None) -> tuple[int, float]:
        if self.km is None or color is None:
            return -1, 0.0
        d = np.linalg.norm(self.km.cluster_centers_ - color, axis=1)
        team = int(np.argmin(d))
        margin = float((d.max() - d.min()) / (d.sum() + 1e-6))
        return team, margin
