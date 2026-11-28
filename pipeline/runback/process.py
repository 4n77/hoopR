"""The game pipeline: detections -> tracks -> events -> bundle. Detector-agnostic."""
from __future__ import annotations

from collections.abc import Iterable

import cv2
import numpy as np

from .camera import camera_from_homography
from .court import FIBA, Court
from .events import EventConfig, Rim, infer_events
from .export import export, series_from_tracks
from .prepare import fit_teams, prepare
from .tracker import CourtTracker, TrackerConfig
from .types import Detection


def rim_from_camera(P: np.ndarray, court: Court) -> Rim:
    pts = np.array([[0, court.ring_y, court.ring_h, 1.0], [-court.ring_d / 2, court.ring_y, court.ring_h, 1.0], [court.ring_d / 2, court.ring_y, court.ring_h, 1.0]])
    uv = (P @ pts.T).T
    uv = uv[:, :2] / uv[:, 2:3]
    return Rim(float(uv[0, 0]), float(uv[0, 1]), float(np.linalg.norm(uv[2] - uv[1]) / 2))


def keep_on_court(dets: list[Detection], img_to_court: np.ndarray, w: int, h: int, ignore: list[np.ndarray], court: Court) -> list[Detection]:
    """Drop people off the court (sidelines, adjacent courts) and inside user-painted ignore zones."""
    out = []
    for d in dets:
        x0, _, x1, y1 = d.box
        fx, fy = (x0 + x1) / 2 / w, y1 / h
        if any(cv2.pointPolygonTest(z.astype(np.float32), (fx, fy), False) >= 0 for z in ignore):
            continue
        v = img_to_court @ np.array([fx, fy, 1.0])
        cx, cy = v[:2] / v[2]
        if abs(cx) > court.width / 2 + 1.0 or cy < -1.0 or cy > court.half_length + 1.0:
            continue
        out.append(d)
    return out


def lab_to_hex(lab: np.ndarray) -> str:
    bgr = cv2.cvtColor(np.uint8([[np.clip(lab, 0, 255)]]), cv2.COLOR_LAB2BGR)[0, 0]
    return "#%02X%02X%02X" % (int(bgr[2]), int(bgr[1]), int(bgr[0]))


def process(
    frames: Iterable[tuple[int, np.ndarray, list[Detection], np.ndarray | None, float]],
    *,
    court_to_image: np.ndarray,
    fps: float,
    width: int,
    height: int,
    players: int,
    out_path: str,
    game_id: str,
    title: str,
    sample: bool = False,
    ignore_zones: list[np.ndarray] | None = None,
    court: Court = FIBA,
    names: dict[int, str] | None = None,
    team_fit_frames: int = 60,
):
    img_to_court = np.linalg.inv(court_to_image)
    P = camera_from_homography(court_to_image, width, height)
    tracker = CourtTracker(TrackerConfig(fps=fps, max_players=players))
    ball_xy: list[np.ndarray] = []
    ball_size: list[float] = []
    buffer = []
    teams = None

    def run(fi, img, dets):
        dets = keep_on_court(dets, img_to_court, width, height, ignore_zones or [], court)
        prepare(dets, img, img_to_court, teams, P)
        tracker.update(fi, dets)

    for fi, img, dets, bxy, bsize in frames:
        ball_xy.append(bxy if bxy is not None else np.array([np.nan, np.nan]))
        ball_size.append(bsize)
        if teams is None:
            buffer.append((fi, img, dets))
            if len(buffer) >= team_fit_frames:
                teams = fit_teams([(im, keep_on_court(ds, img_to_court, width, height, ignore_zones or [], court)) for _, im, ds in buffer])
                for b in buffer:
                    run(*b)
                buffer = []
            continue
        run(fi, img, dets)
    if teams is None:
        teams = fit_teams([(im, ds) for _, im, ds in buffer])
        for b in buffer:
            run(*b)

    tracks = tracker.finish()
    n = len(ball_xy)
    by_team: dict[int, int] = {}
    labels: dict[int, str] = {}
    for t in sorted(tracks, key=lambda t: (t.team, t.history[0].frame)):
        by_team[t.team] = by_team.get(t.team, 0) + 1
        labels[t.id] = f"{'AB'[max(0, t.team)]}{by_team[t.team]}"
    team_ids = {0: "A", 1: "B", -1: "A"}
    series = series_from_tracks(tracks, n, labels, team_ids)
    ball = np.array(ball_xy)
    events = infer_events(series, ball, rim_from_camera(P, court), EventConfig(fps=fps, court=court), ball_size=np.array(ball_size), P=P)
    centres = teams.km.cluster_centers_ if teams.km is not None else [np.array([255, 128, 128]), np.array([60, 160, 140])]
    display = {labels[t.id]: (names or {}).get(t.id, f"Player {labels[t.id]}") for t in tracks}
    doc = export(
        out_path,
        game_id=game_id,
        title=title,
        sample=sample,
        fps=fps,
        width=width,
        height=height,
        court_to_image=court_to_image,
        players=series,
        display=display,
        ball=ball,
        events=events,
        teams=[{"id": "A", "name": "Team A", "color": lab_to_hex(centres[0])}, {"id": "B", "name": "Team B", "color": lab_to_hex(centres[1])}],
    )
    return doc, tracks, labels, tracker
