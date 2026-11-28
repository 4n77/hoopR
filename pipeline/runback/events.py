"""
Game events from tracking: who had the ball, shots (made / missed), rebounds, assists, steals,
blocks and turnovers. Every event carries a confidence; the app holds back anything below 0.7
for review instead of counting it.

Inputs are per-frame arrays so this runs the same on real tracking output and on the simulator.
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np

from .camera import sphere_diameter_px
from .court import FIBA, Court

BALL_D = 0.24  # metres

L_WR, R_WR, NOSE = 9, 10, 0


@dataclass
class PlayerSeries:
    id: str
    team: str
    box: np.ndarray  # (N, 4) x0 y0 x1 y1 px, NaN when not visible
    kps: np.ndarray  # (N, 17, 3)
    court: np.ndarray  # (N, 2) metres
    id_conf: np.ndarray  # (N,)


@dataclass
class Rim:
    cx: float
    cy: float
    half_w: float  # px


@dataclass
class Event:
    t: float
    type: str
    player_id: str
    team: str
    related: str | None = None
    made: bool | None = None
    points: int | None = None
    beyond_arc: bool | None = None
    court_xy: tuple[float, float] | None = None
    offensive: bool | None = None
    confidence: float = 0.9


@dataclass
class Segment:
    holder: str
    start: int
    end: int  # inclusive
    clarity: float  # how clearly this player (and only this player) had it
    grab_clarity: float = 1.0  # same, over the first moments: the grab is what rebounds and steals hinge on


@dataclass
class Shot:
    release: int
    result: int
    made: bool
    shooter: str | None
    reason: str
    ball_seen: float
    blocked_by: str | None = None
    # 1 = clear call; lower when the ball crossed near the ring's edge (one camera can't see depth)
    clarity: float = 1.0


@dataclass
class EventConfig:
    fps: float = 30.0
    hold_radius: float = 0.38  # x box height
    min_hold_frames: int = 9  # 0.3 s: a pass flying past a defender isn't possession
    assist_window_s: float = 3.0
    court: Court = field(default_factory=lambda: FIBA)
    three_points: int = 3
    two_points: int = 2


def fill_gaps(xy: np.ndarray, max_gap: int = 4) -> np.ndarray:
    out = xy.copy()
    n = len(xy)
    i = 0
    while i < n:
        if np.isnan(out[i, 0]):
            j = i
            while j < n and np.isnan(out[j, 0]):
                j += 1
            if 0 < i and j < n and j - i <= max_gap:
                for k in range(i, j):
                    u = (k - i + 1) / (j - i + 1)
                    out[k] = out[i - 1] * (1 - u) + out[j] * u
            i = j
        else:
            i += 1
    return out


def smooth_size(size: np.ndarray | None, half: int = 5) -> np.ndarray | None:
    """Ball box width is noisy frame to frame; a rolling median makes it usable as a depth cue."""
    if size is None:
        return None
    out = np.full_like(size, np.nan, dtype=float)
    for i in range(len(size)):
        w = size[max(0, i - half) : i + half + 1]
        w = w[~np.isnan(w)]
        if len(w) >= 3 and not np.isnan(size[i]):
            out[i] = float(np.median(w))
    return out


# ------------------------------------------------------------------------------------------
def possession(players: list[PlayerSeries], ball: np.ndarray, cfg: EventConfig, ball_size: np.ndarray | None = None, P: np.ndarray | None = None) -> tuple[list[str | None], list[float]]:
    """
    Per-frame ball holder (or None in flight / loose) and how clear-cut that call was.

    Depth check: one camera can't tell whether the ball is in front of or behind a player who
    overlaps it on screen. The ball's apparent size can: at each player's spot on the court the
    calibrated camera says how big a ball in their hands should look. If the sizes disagree, that
    player isn't holding it.
    """
    n = len(ball)
    holder: list[str | None] = [None] * n
    clarity = [0.0] * n
    for f in range(n):
        b = ball[f]
        if np.isnan(b[0]):
            continue
        best, best_d, second = None, math.inf, math.inf
        size = ball_size[f] if ball_size is not None else float("nan")
        # Where would the ball be if it were lying on the floor? (only meaningful with a size reading)
        floor_xy, floor_fit = None, math.inf
        if P is not None and not np.isnan(size):
            Hf = P[:, [0, 1, 3]]
            v = np.linalg.solve(Hf, np.array([b[0], b[1] + size / 2, 1.0]))
            if abs(v[2]) > 1e-9:
                floor_xy = v[:2] / v[2]
                floor_fit = abs(math.log(size / max(1e-6, sphere_diameter_px(P, float(floor_xy[0]), float(floor_xy[1]), BALL_D / 2))))
        for p in players:
            box = p.box[f]
            if np.isnan(box[0]):
                continue
            if P is not None and not np.isnan(p.court[f, 0]):
                cx, cy = float(p.court[f, 0]), float(p.court[f, 1])
                if not np.isnan(size):
                    expect = sphere_diameter_px(P, cx, cy, 1.0)  # ball at hand height over their feet
                    ratio = size / max(expect, 1e-6)
                    if ratio < 0.87 or ratio > 1.15:
                        continue
                    # ball on the floor away from this player explains its size better: not theirs
                    if floor_xy is not None and abs(math.log(ratio)) > floor_fit + 0.04 and np.linalg.norm(floor_xy - p.court[f]) > 0.9:
                        continue
                # in someone's hands the ball is between knee and well above head height, not on the floor
                lo = P @ np.array([cx, cy, 0.6, 1.0])
                hi = P @ np.array([cx, cy, 2.9, 1.0])
                if not (hi[1] / hi[2] - 6 <= b[1] <= lo[1] / lo[2] + 2):
                    continue
            bh = box[3] - box[1]
            # a held ball moves sideways with its holder (dribbles are vertical); a ball lying still
            # next to a moving player isn't theirs
            f0, f1 = max(0, f - 3), min(n - 1, f + 3)
            if f1 > f0 and not np.isnan(ball[f0, 0]) and not np.isnan(ball[f1, 0]) and not np.isnan(p.box[f0, 0]) and not np.isnan(p.box[f1, 0]):
                vb = (ball[f1, 0] - ball[f0, 0]) / (f1 - f0)
                vp = ((p.box[f1, 0] + p.box[f1, 2]) - (p.box[f0, 0] + p.box[f0, 2])) / 2 / (f1 - f0)
                if abs(vb - vp) > 0.06 * bh:
                    continue
            hands = [p.kps[f, k, :2] for k in (L_WR, R_WR) if p.kps[f, k, 2] > 0.3]
            if hands:
                d = min(np.linalg.norm(b - h) for h in hands)
            else:
                d = np.linalg.norm(b - [(box[0] + box[2]) / 2, box[1] + bh * 0.55])
            d /= max(bh, 1)
            if d < best_d:
                best, best_d, second = p.id, d, best_d
            elif d < second:
                second = d
        if best is not None and best_d < cfg.hold_radius:
            holder[f] = best
            clarity[f] = float(min(1.0, (second - best_d) / cfg.hold_radius)) if second < math.inf else 1.0
    return holder, clarity


def segments(holder: list[str | None], clarity: list[float], cfg: EventConfig, teams: dict[str, str] | None = None) -> list[Segment]:
    """
    Debounced, sticky possession. A player must keep the ball a few frames to count as having it.
    Handing the ball between OPPONENTS needs evidence: a moment of free ball (pass, tip, loose ball)
    or a sustained hold. That stops a defender who merely overlaps the ball in 2D from "stealing" it.
    """
    segs: list[Segment] = []
    f, n = 0, len(holder)
    teams = teams or {}
    while f < n:
        h = holder[f]
        if h is None:
            f += 1
            continue
        g = f
        # allow short dropouts (dribble, hand occlusion) inside one possession
        while g + 1 < n and (holder[g + 1] == h or (holder[g + 1] is None and h in holder[g + 2 : g + 5])):
            g += 1
        # brief flicker to someone else, then back: still this possession
        if g + 1 < n:
            ahead = holder[g + 1 : g + 1 + int(cfg.fps * 0.35)]
            if ahead and h in ahead and ahead.count(h) >= 2:
                k = g + 1 + max(i for i, x in enumerate(ahead) if x == h)
                holder[g + 1 : k] = [h] * (k - g - 1)
                continue
        length = g - f + 1
        if length >= cfg.min_hold_frames:
            c = float(np.mean([clarity[k] for k in range(f, g + 1) if holder[k] == h]))
            first = [clarity[k] for k in range(f, min(g + 1, f + 10)) if holder[k] == h]
            gc = float(np.mean(first)) if first else c
            prev = segs[-1] if segs else None
            free = f - prev.end - 1 if prev else 99
            if prev and prev.holder == h and f - prev.end < cfg.fps * 0.5:
                prev.end = g
            elif prev and teams.get(prev.holder) != teams.get(h) and free < 2 and length < cfg.fps * 0.5:
                pass  # opponent "touch" with no free ball and no sustained hold: ignore
            else:
                segs.append(Segment(h, f, g, c, gc))
        f = g + 1
    # A pass that flies past a defender can look like a short possession by that defender. If the
    # ball goes straight back to the same team within a second, it was a pass, not a steal and back.
    out: list[Segment] = []
    for i, s in enumerate(segs):
        prev = out[-1] if out else None
        nxt = segs[i + 1] if i + 1 < len(segs) else None
        if prev and nxt and teams.get(prev.holder) == teams.get(nxt.holder) != teams.get(s.holder) and s.end - s.start < cfg.fps * 1.0:
            continue
        out.append(s)
    return out


def detect_shots(ball: np.ndarray, rim: Rim, segs: list[Segment], players: dict[str, PlayerSeries], cfg: EventConfig) -> list[Shot]:
    """
    Rim-plane crossing (same rule as the on-device solo tracker): the ball enters the zone above
    the ring, then comes down through the rim plane. Inside the ring = make. Blocks: a shooting
    motion whose ball never reaches the rim and is turned back next to a defender.
    """
    shots: list[Shot] = []
    n = len(ball)
    above = lambda p: p[1] < rim.cy - rim.half_w * 0.3 and p[1] > rim.cy - rim.half_w * 14 and abs(p[0] - rim.cx) < rim.half_w * 5  # noqa: E731
    f = 0
    while f < n:
        p = ball[f]
        if np.isnan(p[0]) or not above(p):
            f += 1
            continue
        armed = f
        result, made, reason, edge = None, False, "BALL_LOST", 1.0
        g = f + 1
        while g < n and g - armed < cfg.fps * 2.5:
            q0, q1 = ball[g - 1], ball[g]
            if not np.isnan(q0[0]) and not np.isnan(q1[0]) and q0[1] < rim.cy <= q1[1]:
                u = (rim.cy - q0[1]) / max(1e-6, q1[1] - q0[1])
                x = q0[0] + (q1[0] - q0[0]) * u
                made = abs(x - rim.cx) <= rim.half_w * 0.95
                edge = abs(x - rim.cx) / rim.half_w
                if made:
                    # a make drops straight through the net; a rim-out leaves sideways or bounces up
                    before = [ball[k] for k in range(max(0, g - 4), g) if not np.isnan(ball[k, 0])]
                    after = [ball[k] for k in range(g, min(n, g + 6)) if not np.isnan(ball[k, 0])]
                    came_down_on_rim = len(before) >= 2 and all(abs(b[0] - rim.cx) < rim.half_w * 2.2 for b in before[-2:])
                    through_net = len(after) >= 2 and all(abs(a[0] - rim.cx) < rim.half_w * 1.4 and a[1] >= rim.cy - rim.half_w * 0.2 for a in after[:4])
                    # a make keeps falling fast under the ring; a rim-out pops up and hangs first
                    drop = (after[min(3, len(after) - 1)][1] - after[0][1]) / max(1, min(3, len(after) - 1)) if len(after) >= 2 else 0.0
                    made = came_down_on_rim and through_net and drop > rim.half_w * 0.5
                result, reason = g, "THROUGH_RING" if made else "OUTSIDE_RING"
                break
            g += 1
        if result is None:
            result = g
        window = ball[max(0, armed - int(cfg.fps)) : result + 1]
        seen = float(np.mean(~np.isnan(window[:, 0]))) if len(window) else 0.0
        prior = [s for s in segs if s.end <= armed and armed - s.end < cfg.fps * 1.6]
        shooter = prior[-1].holder if prior else None
        release = prior[-1].end if prior else armed
        clarity = 1.0 if reason == "BALL_LOST" else float(min(1.0, abs(edge - 0.95) / 0.35 + 0.35))
        shots.append(Shot(release, result, made, shooter, reason, seen, clarity=clarity))
        # skip past the resolution (and the bounce off the rim)
        f = result + int(cfg.fps * 0.6)

    # Blocked shots: shooting pose at the end of a possession, ball never reaches the rim zone.
    for s in segs:
        p = players.get(s.holder)
        if p is None or any(abs(sh.release - s.end) < cfg.fps * 0.8 for sh in shots):
            continue
        k = p.kps[s.end]
        if k[NOSE, 2] < 0.3 or min(k[L_WR, 1], k[R_WR, 1]) > k[NOSE, 1]:
            continue  # not a shooting motion
        nxt = next((t for t in segs if t.start > s.end), None)
        horizon = min(n - 1, s.end + int(cfg.fps * 1.2))
        if any(above(ball[f]) for f in range(s.end, horizon) if not np.isnan(ball[f, 0])):
            continue
        # nearest opponent's hands to the ball shortly after release
        best, best_d = None, math.inf
        for q in players.values():
            if q.team == p.team:
                continue
            for f in range(s.end, min(n, s.end + int(cfg.fps * 0.5))):
                if np.isnan(q.box[f, 0]) or np.isnan(ball[f, 0]):
                    continue
                bh = q.box[f, 3] - q.box[f, 1]
                hands = [q.kps[f, j, :2] for j in (L_WR, R_WR) if q.kps[f, j, 2] > 0.3]
                if not hands:
                    continue
                d = min(np.linalg.norm(ball[f] - h) for h in hands) / max(bh, 1)
                if d < best_d:
                    best, best_d = q.id, d
        court_gap = min((np.linalg.norm(players[best].court[s.end] - p.court[s.end]) for _ in [0]), default=9) if best else 9
        if best is not None and (best_d < 0.6 or court_gap < 1.6) and (nxt is None or nxt.start - s.end > cfg.fps * 0.3):
            shots.append(Shot(s.end, s.end + int(cfg.fps * 0.4), False, s.holder, "BLOCKED", 0.8, blocked_by=best))
    shots.sort(key=lambda x: x.release)
    return shots


def infer_events(players: list[PlayerSeries], ball_raw: np.ndarray, rim: Rim, cfg: EventConfig, ball_size: np.ndarray | None = None, P: np.ndarray | None = None) -> list[Event]:
    ball = fill_gaps(ball_raw)
    byid = {p.id: p for p in players}
    holder, clarity = possession(players, ball, cfg, smooth_size(ball_size), P)
    segs = segments(holder, clarity, cfg, {p.id: p.team for p in players})
    shots = detect_shots(ball, rim, segs, byid, cfg)
    fps = cfg.fps
    ev: list[Event] = []

    def idc(pid: str, f: int) -> float:
        v = byid[pid].id_conf[min(f, len(byid[pid].id_conf) - 1)]
        return 1.0 if np.isnan(v) else float(v)

    def conf(base: float, *factors: float) -> float:
        c = base
        for x in factors:
            c *= x
        return round(max(0.3, min(0.99, c)), 2)

    shot_iter = iter(shots)
    next_shot = next(shot_iter, None)
    last_pass: tuple[str, int, str] | None = None  # passer, catch frame, receiver
    after_shot: Shot | None = None

    for i, s in enumerate(segs):
        prev = segs[i - 1] if i else None
        # shots released between the previous possession and this one
        while next_shot is not None and next_shot.release < s.start:
            sh = next_shot
            if sh.shooter:
                sp = byid[sh.shooter]
                xy = sp.court[sh.release]
                beyond = bool(cfg.court.beyond_arc(float(xy[0]), float(xy[1]))) if not np.isnan(xy[0]) else False
                pts = cfg.three_points if beyond else cfg.two_points
                c = conf(0.95, 0.6 + 0.4 * sh.ball_seen, idc(sh.shooter, sh.release), 0.7 if sh.reason == "BALL_LOST" else 1.0, 0.55 + 0.45 * sh.clarity)
                ev.append(Event(sh.release / fps, "SHOT", sh.shooter, sp.team, made=sh.made, points=pts, beyond_arc=beyond, court_xy=(float(xy[0]), float(xy[1])) if not np.isnan(xy[0]) else None, confidence=c))
                if sh.blocked_by:
                    ev.append(Event(sh.release / fps, "BLOCK", sh.blocked_by, byid[sh.blocked_by].team, related=sh.shooter, confidence=conf(0.85, idc(sh.blocked_by, sh.release))))
                if sh.made and last_pass and last_pass[2] == sh.shooter and (sh.release - last_pass[1]) / fps <= cfg.assist_window_s:
                    ev.append(Event(sh.result / fps, "ASSIST", last_pass[0], sp.team, related=sh.shooter, confidence=conf(0.9, idc(last_pass[0], last_pass[1]), idc(sh.shooter, sh.release))))
            after_shot = sh
            last_pass = None
            next_shot = next(shot_iter, None)

        h = byid[s.holder]
        if after_shot is not None:
            if not after_shot.made:
                shooter_team = byid[after_shot.shooter].team if after_shot.shooter else None
                # scrums (two sets of hands on the ball) are genuinely 50/50: let a person decide
                ev.append(Event(s.start / fps, "REBOUND", s.holder, h.team, offensive=shooter_team == h.team, confidence=conf(0.95, 0.5 + 0.5 * min(1.0, s.grab_clarity * 1.6), idc(s.holder, s.start))))
            after_shot = None
        elif prev is not None and prev.holder != s.holder:
            ph = byid[prev.holder]
            gap = (s.start - prev.end) / fps
            seen = float(np.mean(~np.isnan(ball_raw[prev.end : s.start + 1, 0]))) if s.start > prev.end else 1.0
            if ph.team == h.team:
                last_pass = (prev.holder, s.start, s.holder)
            elif gap < 2.0:
                c = conf(0.9, 0.6 + 0.4 * seen, idc(s.holder, s.start), idc(prev.holder, prev.end), 0.5 + 0.5 * min(1.0, s.grab_clarity * 1.6))
                ev.append(Event(s.start / fps, "STEAL", s.holder, h.team, related=prev.holder, confidence=c))
                ev.append(Event(s.start / fps, "TURNOVER", prev.holder, ph.team, confidence=c))
                last_pass = None
    ev.sort(key=lambda e: e.t)
    return ev
