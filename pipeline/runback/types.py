from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np


@dataclass
class Detection:
    """One person in one frame. Pixel coordinates."""

    box: np.ndarray  # x0, y0, x1, y1
    kps: np.ndarray | None  # (17, 3) x, y, conf
    conf: float
    feet_px: np.ndarray = field(default_factory=lambda: np.zeros(2))
    court: np.ndarray = field(default_factory=lambda: np.zeros(2))  # metres
    emb: np.ndarray | None = None  # appearance embedding
    team: int = -1  # -1 when the shirt colour read wasn't clear (e.g. partly hidden)
    team_guess: int = -1  # best guess even when unclear
    team_margin: float = 0.0
    height: float = float("nan")  # estimated body height, metres


@dataclass
class FrameRecord:
    frame: int
    det: Detection | None  # None while predicted through occlusion
    court: np.ndarray
    id_conf: float
    ambiguous: bool = False
