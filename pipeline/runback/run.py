"""
Process a game video into a RUNBACK bundle the app can import.

    python -m runback.run --video game.mp4 --calibration calib.json --players 6 --out game.json

calib.json (what the app's calibration step records):
    {"court": "FIBA",
     "points": [{"landmark": "FT_LINE_LEFT", "image": [812, 604]}, ...],   # >= 4, pixel coords
     "ignore": [[[x, y], ...], ...]}                                        # optional, normalised polygons
"""
from __future__ import annotations

import argparse
import json
import os

import cv2
import numpy as np

from .court import FIBA, LANDMARKS
from .detect import BallDetector, PoseDetector
from .process import process


def homography_from_calibration(calib: dict, w: int, h: int) -> np.ndarray:
    pts = calib["points"]
    if len(pts) < 4:
        raise SystemExit("calibration needs at least 4 court points")
    court = np.array([LANDMARKS[p["landmark"]](FIBA) for p in pts], np.float64)
    img = np.array([[p["image"][0] / w, p["image"][1] / h] for p in pts], np.float64)
    H, _ = cv2.findHomography(court, img, 0)
    return H / H[2, 2]


def frames(video: str, pose: PoseDetector, ball: BallDetector, every: int = 1):
    cap = cv2.VideoCapture(video)
    fi = 0
    while True:
        ok, img = cap.read()
        if not ok:
            break
        if fi % every == 0:
            bxy, bsize = ball(img)
            yield fi // every, img, pose(img), bxy, bsize
        fi += 1
    cap.release()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--video", required=True)
    ap.add_argument("--calibration", required=True)
    ap.add_argument("--players", type=int, default=6)
    ap.add_argument("--out", required=True)
    ap.add_argument("--pose", default="yolo11m-pose.pt")
    ap.add_argument("--ball", default="yolo11m.pt")
    ap.add_argument("--imgsz", type=int, default=1280)
    ap.add_argument("--max-seconds", type=float, default=0)
    args = ap.parse_args()

    cap = cv2.VideoCapture(args.video)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30.0
    w, h = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH)), int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT))
    cap.release()
    calib = json.load(open(args.calibration))
    H = homography_from_calibration(calib, w, h)
    ignore = [np.array(z, np.float32) for z in calib.get("ignore", [])]
    pose = PoseDetector(args.pose, imgsz=args.imgsz)
    ball = BallDetector(args.ball, imgsz=args.imgsz)
    it = frames(args.video, pose, ball)
    if args.max_seconds:
        limit = int(args.max_seconds * fps)
        it = (x for x in it if x[0] < limit)
    doc, tracks, labels, tracker = process(it, court_to_image=H, fps=fps, width=w, height=h, players=args.players, out_path=args.out, game_id=os.path.splitext(os.path.basename(args.video))[0], title=os.path.basename(args.video), ignore_zones=ignore)
    print(f"{len(tracks)} players tracked, {len(doc['events'])} events, {tracker.swaps_corrected} swaps corrected -> {args.out}")


if __name__ == "__main__":
    main()
