"""Export a processed game in the bundle format the app plays back (mobile/src/domain/game/types.ts)."""
from __future__ import annotations

import json
import math
from dataclasses import dataclass, field
from typing import Any

import numpy as np


@dataclass
class TrackOut:
    player_id: str
    t0_ms: float
    hz: float
    box: list[float] = field(default_factory=list)  # cx, cy, w, h normalised
    kp: list[float] = field(default_factory=list)  # 17 * (x, y, conf)
    court: list[float] = field(default_factory=list)  # x, y metres
    id_conf: list[float] = field(default_factory=list)


def _r(v: float, nd: int) -> float | None:
    if v is None or (isinstance(v, float) and math.isnan(v)):
        return None
    return round(float(v), nd)


def track_json(tr: TrackOut) -> dict[str, Any]:
    return {
        "playerId": tr.player_id,
        "t0": round(tr.t0_ms),
        "hz": tr.hz,
        "box": [_r(v, 4) for v in tr.box],
        "kp": [_r(v, 3) for v in tr.kp],
        "court": [_r(v, 2) for v in tr.court],
        "idConf": [_r(v, 2) for v in tr.id_conf],
    }


def write_bundle(path: str, *, game_id: str, title: str, sample: bool, video: dict, court_to_image: np.ndarray | None, scoring: str, game_to: int, teams: list[dict], players: list[dict], tracks: list[TrackOut], ball: dict | None, events: list[dict]):
    c2i = court_to_image
    i2c = np.linalg.inv(c2i) if c2i is not None else None
    norm = lambda m: None if m is None else [round(float(v), 8) for v in (m / m[2, 2]).flatten()]  # noqa: E731
    doc = {
        "version": 1,
        "id": game_id,
        "title": title,
        "sample": sample,
        "createdAt": 0,
        "video": video,
        "court": {"standard": "FIBA", "imageToCourt": norm(i2c), "courtToImage": norm(c2i)},
        "scoring": scoring,
        "gameTo": game_to,
        "teams": teams,
        "players": players,
        "tracks": [track_json(t) for t in tracks],
        "ball": ball,
        "events": events,
    }
    with open(path, "w") as f:
        json.dump(doc, f, separators=(",", ":"), allow_nan=False)
    return doc
