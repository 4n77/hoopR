"""
Build the app's sample game from the simulator: video + bundle with tracks, poses, ball and events.

    python -m runback.sample --out ../mobile/assets/sample
"""
from __future__ import annotations

import argparse
import os
import random

import numpy as np

from .bundle import TrackOut, write_bundle
from .camera import Camera
from .render import default_camera, render_video
from .sim import Sim

TRACK_HZ = 10
BALL_HZ = 15


def box_from(uv: np.ndarray, w: int, h: int) -> list[float]:
    x0, y0 = uv.min(0)
    x1, y1 = uv.max(0)
    pad = (x1 - x0) * 0.12
    x0, x1, y0, y1 = x0 - pad, x1 + pad, y0 - pad * 0.5, y1 + pad * 0.5
    return [(x0 + x1) / 2 / w, (y0 + y1) / 2 / h, (x1 - x0) / w, (y1 - y0) / h]


def overlap(a: list[float], b: list[float]) -> float:
    ix = max(0.0, min(a[0] + a[2] / 2, b[0] + b[2] / 2) - max(a[0] - a[2] / 2, b[0] - b[2] / 2))
    iy = max(0.0, min(a[1] + a[3] / 2, b[1] + b[3] / 2) - max(a[1] - a[3] / 2, b[1] - b[3] / 2))
    return ix * iy / (a[2] * a[3])


def build(sim: Sim, cam: Camera, out_dir: str, seed: int = 11):
    rng = random.Random(seed)
    os.makedirs(out_dir, exist_ok=True)
    video_path = os.path.join(out_dir, "sample-game.mp4")
    render_video(sim, cam, video_path)

    step = round(30 / TRACK_HZ)
    tracks = {pid: TrackOut(pid, 0, TRACK_HZ) for pid in sim.players}
    for fr in sim.frames[::step]:
        boxes = {}
        depth = {}
        for pid, j in fr.joints.items():
            uv, z = cam.project(j)
            boxes[pid] = box_from(uv, cam.w, cam.h)
            depth[pid] = float(z.mean())
            tr = tracks[pid]
            tr.box += boxes[pid]
            for k in range(17):
                tr.kp += [uv[k, 0] / cam.w, uv[k, 1] / cam.h, 1.0]
            tr.court += [float(fr.feet[pid][0]), float(fr.feet[pid][1])]
        for pid, tr in tracks.items():
            # identity confidence dips when another player in front covers this one
            cover = max((overlap(boxes[pid], boxes[q]) for q in boxes if q != pid and depth[q] < depth[pid]), default=0.0)
            tr.id_conf.append(round(1.0 - 0.45 * min(1.0, cover * 1.5), 2))
            if cover > 0.35:  # mostly hidden: keypoints become uncertain
                for k in range(17):
                    tr.kp[-51 + k * 3 + 2] = 0.4

    bstep = round(30 / BALL_HZ)
    ball_xy: list[float | None] = []
    for fr in sim.frames[::bstep]:
        uv, z = cam.project(fr.ball[None, :])
        ball_xy += [round(float(uv[0, 0] / cam.w), 4), round(float(uv[0, 1] / cam.h), 4)]

    events = []
    low = set(rng.sample(range(len(sim.events)), k=min(2, len(sim.events))))
    for i, e in enumerate(sim.events):
        conf = round(rng.uniform(0.6, 0.68), 2) if i in low else round(rng.uniform(0.82, 0.99), 2)
        ev = {
            "id": f"e{i}",
            "t": round(e.t * 1000),
            "type": e.type,
            "playerId": e.player_id,
            "relatedPlayerId": e.related,
            "team": e.team,
            "confidence": conf,
            "reviewed": False,
        }
        if e.type == "SHOT":
            x, y = e.court_xy
            ev.update(made=bool(e.made), points=int(e.points), beyondArc=bool(e.beyond_arc), courtX=round(x, 2), courtY=round(y, 2), distanceM=round(sim.court.dist_to_ring(x, y), 1))
        if e.type == "REBOUND":
            ev["offensive"] = bool(e.offensive)
        events.append(ev)

    doc = write_bundle(
        os.path.join(out_dir, "sample-game.json"),
        game_id="sample-3v3",
        title="Sample run · 3v3",
        sample=True,
        video={"uri": None, "width": cam.w, "height": cam.h, "fps": 30, "durationMs": round(sim.duration * 1000)},
        court_to_image=cam.floor_homography_normalised(),
        scoring="TWOS_THREES",
        game_to=21,
        teams=[{"id": "A", "name": "White", "color": "#F2F2F2"}, {"id": "B", "name": "Red", "color": "#E0303F"}],
        players=[{"id": p.id, "name": p.name, "nickname": None, "team": p.team, "profileId": None} for p in sim.players.values()],
        tracks=list(tracks.values()),
        ball={"t0": 0, "hz": BALL_HZ, "xy": ball_xy},
        events=events,
    )
    return doc, video_path


def build_from_pipeline(sim: Sim, cam: Camera, out_dir: str, seed: int = 11):
    """
    The sample game as real pipeline output: simulated detections (jittered boxes and poses, missed
    and occluded players) go through the same tracker and event detector as a real video. Names are
    attached the way a user would in WHO'S WHO.
    """
    import json
    from collections import Counter

    from .process import process
    from .synth import synth_frames

    os.makedirs(out_dir, exist_ok=True)
    video_path = os.path.join(out_dir, "sample-game.mp4")
    render_video(sim, cam, video_path)

    rng = np.random.default_rng(seed)
    det_truth: dict[int, str] = {}
    keep_alive = []

    def frames():
        for fi, img, dets, truth in synth_frames(sim, cam, seed=seed):
            for d, pid in zip(dets, truth):
                det_truth[id(d)] = pid
            keep_alive.append(dets)
            X = sim.frames[fi].ball
            uv, _ = cam.project(X[None, :])
            v = np.cross(X - cam.pos, [0, 0, 1.0])
            v = v / np.linalg.norm(v) * 0.12
            e, _ = cam.project(np.array([X + v, X - v]))
            seen = rng.random() > 0.05
            yield fi, img, dets, (uv[0] + rng.normal(0, 1.5, 2)) if seen else None, float(np.linalg.norm(e[0] - e[1]) * rng.normal(1, 0.06)) if seen else float("nan")

    out = os.path.join(out_dir, "sample-game.json")
    doc, tracks, labels, tracker = process(frames(), court_to_image=cam.floor_homography_normalised(), fps=30, width=cam.w, height=cam.h, players=len(sim.players), out_path=out, game_id="sample-3v3", title="Sample run · 3v3", sample=True)
    # WHO'S WHO: name each track after the player it actually followed
    who = {}
    for t in tracks:
        ids = [det_truth[id(r.det)] for r in t.history if r.det is not None and id(r.det) in det_truth]
        if ids:
            who[labels[t.id]] = Counter(ids).most_common(1)[0][0]
    team_of_label = {p["id"]: p["team"] for p in doc["players"]}
    sim_team = {}
    for label, pid in who.items():
        sim_team[team_of_label[label]] = sim.players[pid].team
    team_names = {"A": "White", "B": "Red"}
    for p in doc["players"]:
        pid = who.get(p["id"])
        if pid:
            p["name"] = sim.players[pid].name
    for t in doc["teams"]:
        t["name"] = team_names.get(sim_team.get(t["id"], ""), t["name"])
        t["color"] = "#F2F2F2" if t["name"] == "White" else "#E0303F"
    with open(out, "w") as f:
        json.dump(doc, f, separators=(",", ":"), allow_nan=False)
    return doc, video_path


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default="../mobile/assets/sample")
    ap.add_argument("--seed", type=int, default=7)
    ap.add_argument("--seconds", type=float, default=45)
    ap.add_argument("--truth", action="store_true", help="export ground truth instead of running the pipeline")
    args = ap.parse_args()
    sim = Sim(seed=args.seed, duration=args.seconds).run()
    if args.truth:
        doc, video = build(sim, default_camera(), args.out)
    else:
        doc, video = build_from_pipeline(sim, default_camera(), args.out)
    from collections import Counter

    print(f"true score {sim.score}  events {len(doc['events'])}  video {os.path.getsize(video) / 1e6:.1f}MB  bundle {os.path.getsize(os.path.join(args.out, 'sample-game.json')) / 1e6:.2f}MB")
    print("found:", Counter(e["type"] for e in doc["events"]), "truth:", Counter(e.type for e in sim.events))
    print("review:", sum(1 for e in doc["events"] if e["confidence"] < 0.7))


if __name__ == "__main__":
    main()
