"""Turn tracker + event output into the app's game bundle."""
from __future__ import annotations

import numpy as np

from .bundle import TrackOut, write_bundle
from .events import Event, PlayerSeries
from .tracker import Track


def series_from_tracks(tracks: list[Track], n_frames: int, names: dict[int, str], team_names: dict[int, str]) -> list[PlayerSeries]:
    out = []
    for t in tracks:
        box = np.full((n_frames, 4), np.nan)
        kps = np.zeros((n_frames, 17, 3))
        court = np.full((n_frames, 2), np.nan)
        idc = np.full(n_frames, np.nan)
        for r in t.history:
            if r.frame >= n_frames:
                continue
            court[r.frame] = r.court
            idc[r.frame] = r.id_conf
            if r.det is not None:
                box[r.frame] = r.det.box
                if r.det.kps is not None:
                    kps[r.frame] = r.det.kps
        # fill short gaps (occlusions) by interpolation so the overlay doesn't blink
        for arr in (box, court):
            for c in range(arr.shape[1]):
                col = arr[:, c]
                ok = ~np.isnan(col)
                if ok.sum() >= 2:
                    idx = np.arange(n_frames)
                    gaps = np.interp(idx, idx[ok], col[ok])
                    # only bridge gaps of up to 1.5 s, inside the track's lifetime
                    first, last = idx[ok][0], idx[ok][-1]
                    for i in idx[~ok]:
                        if first < i < last:
                            prev_ok = idx[ok][idx[ok] < i][-1]
                            next_ok = idx[ok][idx[ok] > i][0]
                            if next_ok - prev_ok <= 45:
                                col[i] = gaps[i]
        out.append(PlayerSeries(names[t.id], team_names[t.team], box, kps, court, idc))
    return out


def export(path: str, *, game_id: str, title: str, sample: bool, fps: float, width: int, height: int, court_to_image: np.ndarray, players: list[PlayerSeries], display: dict[str, str], ball: np.ndarray, events: list[Event], teams: list[dict], track_hz: int = 10, ball_hz: int = 15, scoring: str = "TWOS_THREES"):
    n = len(ball)
    step = max(1, round(fps / track_hz))
    outs = []
    for p in players:
        tr = TrackOut(p.id, 0, fps / step)
        for f in range(0, n, step):
            b = p.box[f]
            if np.isnan(b[0]):
                tr.box += [float("nan")] * 4
                tr.kp += [float("nan")] * 51
            else:
                tr.box += [(b[0] + b[2]) / 2 / width, (b[1] + b[3]) / 2 / height, (b[2] - b[0]) / width, (b[3] - b[1]) / height]
                k = p.kps[f]
                for j in range(17):
                    tr.kp += [k[j, 0] / width, k[j, 1] / height, k[j, 2]] if k[j, 2] > 0 else [float("nan"), float("nan"), 0.0]
            tr.court += [float(p.court[f, 0]), float(p.court[f, 1])]
            v = p.id_conf[f]
            tr.id_conf.append(1.0 if np.isnan(v) else float(v))
        outs.append(tr)
    bstep = max(1, round(fps / ball_hz))
    bxy = []
    for f in range(0, n, bstep):
        bxy += [None, None] if np.isnan(ball[f, 0]) else [round(float(ball[f, 0] / width), 4), round(float(ball[f, 1] / height), 4)]
    evs = []
    for i, e in enumerate(events):
        d = {"id": f"e{i}", "t": round(e.t * 1000), "type": e.type, "playerId": e.player_id, "relatedPlayerId": e.related, "team": e.team, "confidence": e.confidence, "reviewed": False}
        if e.type == "SHOT":
            d.update(made=bool(e.made), points=int(e.points or 0), beyondArc=bool(e.beyond_arc))
            if e.court_xy:
                x, y = e.court_xy
                d.update(courtX=round(x, 2), courtY=round(y, 2), distanceM=round(float(np.hypot(x, y - 1.575)), 1))
        if e.type == "REBOUND":
            d["offensive"] = bool(e.offensive)
        evs.append(d)
    return write_bundle(
        path,
        game_id=game_id,
        title=title,
        sample=sample,
        video={"uri": None, "width": width, "height": height, "fps": fps, "durationMs": round(n / fps * 1000)},
        court_to_image=court_to_image,
        scoring=scoring,
        game_to=21,
        teams=teams,
        players=[{"id": p.id, "name": display.get(p.id, p.id), "nickname": None, "team": p.team, "profileId": None} for p in players],
        tracks=outs,
        ball={"t0": 0, "hz": fps / bstep, "xy": bxy},
        events=evs,
    )
