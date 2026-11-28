"""Render a simulated game to video (stick-figure players on a perspective court) through a fixed camera."""
from __future__ import annotations

import math
import subprocess

import cv2
import numpy as np

from .camera import Camera
from .court import Court
from .sim import Sim



def default_camera(w: int = 960, h: int = 540) -> Camera:
    # Elevated, behind-and-to-the-side of the half court, like a phone on a fence.
    return Camera(pos=(9.5, 13.5, 5.2), target=(-0.3, 3.6, 0.6), width=w, height=h, fov_deg=62)


def _court_overlay(img: np.ndarray, cam: Camera, court: Court):
    def poly(points3, color, thick=2, closed=False):
        uv, z = cam.project(np.array(points3))
        if (z <= 0).any():
            return
        cv2.polylines(img, [np.round(uv).astype(np.int32)], closed, color, thick, cv2.LINE_AA)

    hw = court.width / 2
    floor = [(-hw - 1, -1, 0), (hw + 1, -1, 0), (hw + 1, 11, 0), (-hw - 1, 11, 0)]
    uv, _ = cam.project(np.array(floor))
    cv2.fillPoly(img, [np.round(uv).astype(np.int32)], (64, 92, 132), cv2.LINE_AA)
    inner = [(-hw, 0, 0), (hw, 0, 0), (hw, 11, 0), (-hw, 11, 0)]
    uv, _ = cam.project(np.array(inner))
    cv2.fillPoly(img, [np.round(uv).astype(np.int32)], (78, 116, 168), cv2.LINE_AA)
    lw = court.lane_w / 2
    lane = [(-lw, 0, 0), (lw, 0, 0), (lw, court.ft_y, 0), (-lw, court.ft_y, 0)]
    uv, _ = cam.project(np.array(lane))
    cv2.fillPoly(img, [np.round(uv).astype(np.int32)], (60, 70, 150), cv2.LINE_AA)
    white = (235, 235, 235)
    poly(inner, white, 2, True)
    poly(lane, white, 2, True)
    poly([(x, y, 0) for x, y in court.three_line()], white, 2)
    poly([(court.ft_r * math.cos(a), court.ft_y + court.ft_r * math.sin(a), 0) for a in np.linspace(0, math.pi, 30)], white, 2)
    # stanchion, backboard, rim
    poly([(0, -0.9, 0), (0, -0.9, 3.4), (0, court.backboard_y, 3.4)], (40, 40, 40), 4)
    bw = court.backboard_w / 2
    bb = [(-bw, court.backboard_y, 2.9), (bw, court.backboard_y, 2.9), (bw, court.backboard_y, 3.95), (-bw, court.backboard_y, 3.95)]
    uv, _ = cam.project(np.array(bb))
    cv2.fillPoly(img, [np.round(uv).astype(np.int32)], (230, 230, 230), cv2.LINE_AA)
    poly(bb, (60, 60, 60), 2, True)
    r = court.ring_d / 2
    poly([(r * math.cos(a), court.ring_y + r * math.sin(a), court.ring_h) for a in np.linspace(0, 2 * math.pi, 24)], (0, 90, 255), 3, True)


def render_background(cam: Camera, court: Court) -> np.ndarray:
    img = np.zeros((cam.h, cam.w, 3), np.uint8)
    for y in range(cam.h):
        v = int(30 + 40 * y / cam.h)
        img[y, :] = (v + 10, v + 5, v)
    # a fence line in the distance
    for x in range(0, cam.w, 14):
        cv2.line(img, (x, 0), (x + 40, int(cam.h * 0.35)), (70, 70, 60), 1)
    _court_overlay(img, cam, court)
    return img


def draw_player(img, uv: np.ndarray, p, scale: float):
    t = max(2, int(5 * scale))
    pt = lambda i: tuple(np.round(uv[i]).astype(int))  # noqa: E731
    # legs: shorts to the knee, skin below, shoes at the ankle
    for a, b in [(11, 13), (12, 14)]:
        cv2.line(img, pt(a), pt(b), p.shorts, t + 2, cv2.LINE_AA)
    for a, b in [(13, 15), (14, 16)]:
        cv2.line(img, pt(a), pt(b), p.skin, t, cv2.LINE_AA)
    for k in (15, 16):
        cv2.circle(img, pt(k), max(2, t // 2 + 1), p.shoes, -1, cv2.LINE_AA)
    for a, b in [(7, 9), (8, 10)]:
        cv2.line(img, pt(a), pt(b), p.skin, t, cv2.LINE_AA)
    torso = np.round(uv[[5, 6, 12, 11]]).astype(np.int32)
    cv2.fillPoly(img, [torso], p.shirt, cv2.LINE_AA)
    cv2.line(img, pt(5), pt(7), p.shirt, t + 1, cv2.LINE_AA)
    cv2.line(img, pt(6), pt(8), p.shirt, t + 1, cv2.LINE_AA)
    head = uv[0] * 0.5 + uv[17] * 0.5
    rad = max(3, int(np.linalg.norm(uv[17] - uv[0]) * 0.9))
    cv2.circle(img, tuple(np.round(head).astype(int)), rad, p.skin, -1, cv2.LINE_AA)


def render_video(sim: Sim, cam: Camera, out_path: str, crf: int = 30):
    bg = render_background(cam, sim.court)
    proc = subprocess.Popen(
        ["ffmpeg", "-y", "-loglevel", "error", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{cam.w}x{cam.h}", "-r", str(round(1 / (sim.frames[1].t - sim.frames[0].t))), "-i", "-",
         "-an", "-c:v", "libx264", "-preset", "medium", "-crf", str(crf), "-pix_fmt", "yuv420p", "-movflags", "+faststart", out_path],
        stdin=subprocess.PIPE,
    )
    for fr in sim.frames:
        img = render_frame(sim, cam, bg, fr)
        proc.stdin.write(img.tobytes())
    proc.stdin.close()
    proc.wait()
    if proc.returncode:
        raise RuntimeError("ffmpeg failed")


def render_frame(sim: Sim, cam: Camera, bg: np.ndarray, fr) -> np.ndarray:
    """Draw one simulated frame (players back-to-front, ball) over the static court background."""
    img = bg.copy()
    items = []
    for pid, j in fr.joints.items():
        uv, z = cam.project(j)
        items.append((float(z.mean()), "p", pid, uv, z))
    buv, bz = cam.project(fr.ball[None, :])
    items.append((float(bz[0]), "b", None, buv, bz))
    # shadows first
    for pid, feet in fr.feet.items():
        c, _ = cam.project(np.array([[feet[0], feet[1], 0]]))
        cv2.ellipse(img, tuple(np.round(c[0]).astype(int)), (14, 5), 0, 0, 360, (45, 65, 95), -1, cv2.LINE_AA)
    for depth, kind, pid, uv, z in sorted(items, key=lambda x: -x[0]):
        if kind == "p":
            draw_player(img, uv, sim.players[pid], 12 / max(depth, 1))
        else:
            rad = max(3, int(110 / max(depth, 1) * 0.12 * 3))
            cv2.circle(img, tuple(np.round(uv[0]).astype(int)), rad, (30, 110, 235), -1, cv2.LINE_AA)
            cv2.circle(img, tuple(np.round(uv[0]).astype(int)), rad, (20, 50, 120), 1, cv2.LINE_AA)
    return img
