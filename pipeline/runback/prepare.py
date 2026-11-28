"""Turn raw detections into tracker input: feet point, court position, appearance, team."""
from __future__ import annotations

import numpy as np

from .appearance import TeamModel, embed, mean_color, set_hidden
from .camera import pixels_per_metre_up
from .types import Detection

L_ANK, R_ANK = 15, 16


def feet_point(d: Detection) -> np.ndarray:
    k = d.kps
    if k is not None and k[L_ANK, 2] > 0.3 and k[R_ANK, 2] > 0.3:
        return (k[L_ANK, :2] + k[R_ANK, :2]) / 2
    x0, _, x1, y1 = d.box
    return np.array([(x0 + x1) / 2, y1])


def to_court(img_to_court: np.ndarray, px: np.ndarray, w: int, h: int) -> np.ndarray:
    v = img_to_court @ np.array([px[0] / w, px[1] / h, 1.0])
    return v[:2] / v[2]


def body_height(d: Detection, P: np.ndarray | None) -> float:
    """Nose-to-ankle span over the camera's vertical scale at the player's feet. NaN when unreliable."""
    k = d.kps
    if P is None or k is None or min(k[0, 2], k[L_ANK, 2], k[R_ANK, 2]) < 0.5:
        return float("nan")
    if min(k[9, 1], k[10, 1]) < k[0, 1]:  # hands above head: shooting / jumping, skip
        return float("nan")
    ppm = pixels_per_metre_up(P, float(d.court[0]), float(d.court[1]))
    span = (k[L_ANK, 1] + k[R_ANK, 1]) / 2 - k[0, 1]
    return float(span / ppm / 0.89) if ppm > 0 else float("nan")


TEAM_MARGIN = 0.12


def nearer_boxes(dets: list[Detection], i: int) -> list[np.ndarray]:
    """Boxes of people overlapping detection i and standing nearer the camera (feet lower in frame)."""
    a = dets[i].box
    out = []
    for j, d in enumerate(dets):
        b = d.box
        if j == i or b[3] <= a[3]:
            continue
        if min(a[2], b[2]) > max(a[0], b[0]) and min(a[3], b[3]) > max(a[1], b[1]):
            # shrink to the body core: box padding isn't really covering anything
            pw = (b[2] - b[0]) * 0.12
            out.append(np.array([b[0] + pw, b[1], b[2] - pw, b[3]]))
    return out


def prepare(dets: list[Detection], img: np.ndarray, img_to_court: np.ndarray, teams: TeamModel | None, P: np.ndarray | None = None) -> list[Detection]:
    h, w = img.shape[:2]
    for i, d in enumerate(dets):
        d.feet_px = feet_point(d)
        d.court = to_court(img_to_court, d.feet_px, w, h)
        # Sample colour only from the visible part of this player (people in front are masked out).
        hidden = nearer_boxes(dets, i)
        set_hidden(hidden)
        try:
            d.emb = embed(img, d)
            color = mean_color(img, d)
        finally:
            set_hidden([])
        d.height = body_height(d, P) if not hidden else float("nan")
        if teams is not None and color is not None:
            team, margin = teams.predict(color)
            d.team = team if margin > TEAM_MARGIN else -1
            d.team_guess, d.team_margin = team, margin
    return dets


def fit_teams(samples: list[tuple[np.ndarray, list[Detection]]]) -> TeamModel:
    colors = []
    for img, dets in samples:
        for i, d in enumerate(dets):
            set_hidden(nearer_boxes(dets, i))
            c = mean_color(img, d)
            set_hidden([])
            if c is not None:
                colors.append(c)
    return TeamModel().fit(colors)
