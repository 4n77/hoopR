"""
Identity tracking built for pickup basketball.

Why not just a generic MOT tracker: players in the paint overlap heavily in the image, teammates
often wear identical shirts, and generic trackers swap IDs exactly there. This tracker:

  * associates in COURT space (metres) using the calibration homography, so two players who
    overlap on screen but stand a metre apart in depth stay separate;
  * never assigns a detection to a track of the other team (hard constraint);
  * predicts lost players through occlusion with a constant-velocity Kalman filter (up to 3 s)
    and re-attaches them by position + appearance;
  * freezes appearance galleries while two teammates are close, then re-checks the pair after
    they separate and swaps back if that explains the observations better;
  * caps identities at the number of players in the game, and stitches broken tracklets offline.

Identity confidence (0..1) is recorded per frame and drops whenever the tracker is predicting
or two players were tangled, so the app can show it and low-confidence events go to review.
"""
from __future__ import annotations

from dataclasses import dataclass, field

import numpy as np
from scipy.optimize import linear_sum_assignment

from .types import Detection, FrameRecord

INF = 1e6


class Kalman2D:
    """Constant-velocity Kalman filter on court (x, y) in metres."""

    def __init__(self, xy: np.ndarray, dt: float):
        self.x = np.array([xy[0], xy[1], 0.0, 0.0])
        self.P = np.diag([0.3, 0.3, 4.0, 4.0])
        self.F = np.eye(4)
        self.F[0, 2] = self.F[1, 3] = dt
        q = 6.0  # players accelerate hard
        G = np.array([[dt**2 / 2, 0], [0, dt**2 / 2], [dt, 0], [0, dt]])
        self.Q = G @ G.T * q
        self.H = np.array([[1.0, 0, 0, 0], [0, 1.0, 0, 0]])

    def predict(self):
        self.x = self.F @ self.x
        self.P = self.F @ self.P @ self.F.T + self.Q
        # pickup players don't exceed ~9 m/s
        v = np.linalg.norm(self.x[2:])
        if v > 9:
            self.x[2:] *= 9 / v

    def update(self, z: np.ndarray, r: float):
        R = np.eye(2) * r
        y = z - self.H @ self.x
        S = self.H @ self.P @ self.H.T + R
        K = self.P @ self.H.T @ np.linalg.inv(S)
        self.x = self.x + K @ y
        self.P = (np.eye(4) - K @ self.H) @ self.P

    @property
    def pos(self) -> np.ndarray:
        return self.x[:2].copy()

    def sigma(self) -> float:
        return float(np.sqrt(max(self.P[0, 0], self.P[1, 1])))


@dataclass
class Track:
    id: int
    team: int
    kf: Kalman2D
    gallery: np.ndarray | None
    last_seen: int
    hits: int = 1
    frozen_until: int = -1
    history: list[FrameRecord] = field(default_factory=list)
    close_to: set[int] = field(default_factory=set)
    gallery_before_contact: np.ndarray | None = None
    heights: list[float] = field(default_factory=list)
    team_votes: dict[int, int] = field(default_factory=dict)
    box: np.ndarray | None = None
    box_vel: np.ndarray = field(default_factory=lambda: np.zeros(4))

    def predicted_box(self, frames_ahead: int) -> np.ndarray | None:
        return None if self.box is None else self.box + self.box_vel * frames_ahead

    @property
    def height(self) -> float:
        return float(np.median(self.heights[-90:])) if len(self.heights) >= 5 else float("nan")


@dataclass
class TrackerConfig:
    fps: float = 30.0
    max_players: int = 10
    gate_m: float = 1.6
    lost_s: float = 3.0
    w_app: float = 1.6
    close_m: float = 1.0
    separate_m: float = 1.6
    swap_margin: float = 0.08
    gallery_momentum: float = 0.9
    w_height: float = 1.2
    height_tol: float = 0.06
    w_iou: float = 0.8
    ambiguity_margin: float = 0.3


def iou(a: np.ndarray | None, b: np.ndarray) -> float:
    if a is None:
        return 0.0
    ix = max(0.0, min(a[2], b[2]) - max(a[0], b[0]))
    iy = max(0.0, min(a[3], b[3]) - max(a[1], b[1]))
    inter = ix * iy
    union = (a[2] - a[0]) * (a[3] - a[1]) + (b[2] - b[0]) * (b[3] - b[1]) - inter
    return inter / union if union > 0 else 0.0


def cosdist(a: np.ndarray | None, b: np.ndarray | None) -> float:
    if a is None or b is None:
        return 0.5
    return float(1 - np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))


class CourtTracker:
    def __init__(self, cfg: TrackerConfig):
        self.cfg = cfg
        self.dt = 1.0 / cfg.fps
        self.tracks: list[Track] = []
        self.dead: list[Track] = []
        self.next_id = 0
        self.frame = -1
        self.swaps_corrected = 0

    # ---------------------------------------------------------------------------------
    def update(self, frame: int, dets: list[Detection]) -> None:
        self.frame = frame
        for t in self.tracks:
            t.kf.predict()

        # One joint assignment over every live track (recently seen or temporarily lost), so a
        # briefly hidden player still competes for their own detection when they reappear.
        unmatched = list(range(len(dets)))
        matches, unmatched = self._assign(list(self.tracks), dets, unmatched)

        self._ambiguous = set()
        for t, di in matches:
            self._apply(t, dets[di], ambiguous=(t.id, di) in self._ambiguous)
        matched_ids = {t.id for t, _ in matches}
        for t in self.tracks:
            if t.id not in matched_ids:
                # Most misses are occlusions: the hidden player is usually right behind someone,
                # so stop extrapolating them across the court.
                t.kf.x[2:] *= 0.8
                conf = max(0.2, 1 - (frame - t.last_seen) / (self.cfg.fps * self.cfg.lost_s))
                t.history.append(FrameRecord(frame, None, t.kf.pos, round(conf * 0.7, 2)))

        # 3) new identities only while below the player count (spectators, refs, people walking past stay out)
        for di in unmatched:
            d = dets[di]
            if len(self.tracks) < self.cfg.max_players and d.conf > 0.5 and d.team >= 0:
                self._spawn(d)

        # 4) retire long-lost tracks
        keep = []
        for t in self.tracks:
            if frame - t.last_seen > self.cfg.fps * self.cfg.lost_s:
                self.dead.append(t)
            else:
                keep.append(t)
        self.tracks = keep

        self._crossing_guard()

    # ---------------------------------------------------------------------------------
    def _assign(self, tracks: list[Track], dets: list[Detection], idx: list[int]):
        if not tracks or not idx:
            return [], idx
        C = np.full((len(tracks), len(idx)), INF)
        for i, t in enumerate(tracks):
            lost_s = max(0, self.frame - t.last_seen - 1) * self.dt
            lost = lost_s > 0
            # the gate grows while a player is out of sight (they keep moving)
            gate = self.cfg.gate_m + min(6.0, lost_s * 5.0) + 0.6 * t.kf.sigma()
            for j, di in enumerate(idx):
                d = dets[di]
                if d.team >= 0 and t.team >= 0 and d.team != t.team:
                    continue  # never cross teams
                dc = float(np.linalg.norm(t.kf.pos - d.court))
                if dc > gate:
                    continue
                wa = self.cfg.w_app * (1.5 if lost else 1.0)
                # unclear team read: still lean on the best guess
                team_pen = 0.0
                if d.team < 0 and d.team_guess >= 0 and t.team >= 0 and d.team_guess != t.team:
                    team_pen = 0.6 + 4.0 * d.team_margin
                pb = t.predicted_box(self.frame - t.last_seen)
                iou_pen = self.cfg.w_iou * (1 - iou(pb, d.box)) if pb is not None and not lost else 0.0
                C[i, j] = dc / max(0.5, gate * 0.5) + wa * cosdist(t.gallery, d.emb) + self._height_cost(t, d) + team_pen + iou_pen + 0.15 * lost_s
        rows, cols = linear_sum_assignment(C)
        out, used = [], set()
        self._ambiguous = getattr(self, '_ambiguous', set())
        for r, c in zip(rows, cols):
            if C[r, c] < INF:
                out.append((tracks[r], idx[c]))
                used.add(idx[c])
                # Too close to call: another track wanted this detection almost as much, or this
                # track had an almost-as-good alternative.
                others = [C[k, c] for k in range(len(tracks)) if k != r] + [C[r, k] for k in range(len(idx)) if k != c]
                if others and min(others) - C[r, c] < self.cfg.ambiguity_margin:
                    self._ambiguous.add((tracks[r].id, idx[c]))
        return out, [i for i in idx if i not in used]

    def _height_cost(self, t: Track, d: Detection) -> float:
        th = t.height
        if np.isnan(th) or np.isnan(d.height):
            return 0.0
        return self.cfg.w_height * min(1.0, abs(th - d.height) / self.cfg.height_tol)

    def _apply(self, t: Track, d: Detection, ambiguous: bool = False):
        r = 0.02 + 0.002 * max(0.0, d.court[1])  # farther from the camera = noisier
        t.kf.update(d.court, r)
        frozen = self.frame <= t.frozen_until or bool(t.close_to)
        if d.emb is not None and not frozen:
            m = self.cfg.gallery_momentum
            t.gallery = d.emb if t.gallery is None else m * t.gallery + (1 - m) * d.emb
        if not frozen and not np.isnan(d.height):
            t.heights.append(d.height)
        if d.team >= 0:
            t.team_votes[d.team] = t.team_votes.get(d.team, 0) + 1
            t.team = max(t.team_votes, key=t.team_votes.get)
        gap = self.frame - t.last_seen
        conf = 1.0 if gap <= 1 else max(0.5, 1 - gap / (self.cfg.fps * self.cfg.lost_s))
        if t.close_to:
            conf = min(conf, 0.75)
        if ambiguous:
            conf = min(conf, 0.55)
        if t.box is not None and gap <= 3:
            t.box_vel = 0.6 * t.box_vel + 0.4 * (d.box - t.box) / max(1, gap)
        t.box = d.box.copy()
        t.last_seen = self.frame
        t.hits += 1
        t.history.append(FrameRecord(self.frame, d, t.kf.pos, round(conf, 2), ambiguous))

    def _spawn(self, d: Detection):
        t = Track(self.next_id, d.team, Kalman2D(d.court, self.dt), d.emb, self.frame, box=d.box.copy())
        t.team_votes[d.team] = 1
        if not np.isnan(d.height):
            t.heights.append(d.height)
        t.history.append(FrameRecord(self.frame, d, d.court.copy(), 0.8))
        self.next_id += 1
        self.tracks.append(t)

    # ---------------------------------------------------------------------------------
    def _crossing_guard(self):
        """Teammates that come together: freeze galleries; when they split, check for a swap."""
        ts = [t for t in self.tracks if self.frame - t.last_seen <= 1]
        for i in range(len(ts)):
            for j in range(i + 1, len(ts)):
                a, b = ts[i], ts[j]
                if a.team != b.team:
                    continue
                dist = float(np.linalg.norm(a.kf.pos - b.kf.pos))
                if dist < self.cfg.close_m and b.id not in a.close_to:
                    a.close_to.add(b.id)
                    b.close_to.add(a.id)
                    a.gallery_before_contact = a.gallery
                    b.gallery_before_contact = b.gallery
                elif dist > self.cfg.separate_m and b.id in a.close_to:
                    a.close_to.discard(b.id)
                    b.close_to.discard(a.id)
                    self._maybe_swap(a, b)

    def _maybe_swap(self, a: Track, b: Track):
        ea = a.history[-1].det.emb if a.history and a.history[-1].det else None
        eb = b.history[-1].det.emb if b.history and b.history[-1].det else None
        ga, gb = a.gallery_before_contact, b.gallery_before_contact
        if ea is None or eb is None or ga is None or gb is None:
            return
        keep = cosdist(ga, ea) + cosdist(gb, eb)
        swap = cosdist(ga, eb) + cosdist(gb, ea)
        if swap + self.cfg.swap_margin < keep:
            # The pair came out of the contact the other way round: swap everything since contact.
            start = max(
                next((r.frame for r in reversed(a.history) if r.id_conf >= 0.99), a.history[0].frame),
                next((r.frame for r in reversed(b.history) if r.id_conf >= 0.99), b.history[0].frame),
            )
            ha = [r for r in a.history if r.frame > start]
            hb = [r for r in b.history if r.frame > start]
            a.history = [r for r in a.history if r.frame <= start] + hb
            b.history = [r for r in b.history if r.frame <= start] + ha
            a.kf, b.kf = b.kf, a.kf
            a.last_seen, b.last_seen = b.last_seen, a.last_seen
            self.swaps_corrected += 1
        a.gallery_before_contact = b.gallery_before_contact = None

    # ---------------------------------------------------------------------------------
    def finish(self) -> list[Track]:
        """All tracklets, with broken ones stitched together offline."""
        allt = sorted(self.tracks + self.dead, key=lambda t: t.history[0].frame)
        merged = stitch(allt, self.cfg)
        for t in merged:
            t.history.sort(key=lambda r: r.frame)
            drop_jumps(t)
        return merged


def stitch(tracks: list[Track], cfg: TrackerConfig) -> list[Track]:
    """Join tracklets of the same player: same team, no time overlap, reachable at running pace, similar look."""
    merged: list[Track] = []
    for t in tracks:
        best, best_cost = None, 1.5
        t0 = t.history[0].frame
        for m in merged:
            if m.team != t.team or m.history[-1].frame >= t0:
                continue
            gap_s = (t0 - m.history[-1].frame) / cfg.fps
            dist = float(np.linalg.norm(m.history[-1].court - t.history[0].court))
            if dist > 1.0 + gap_s * 7.0:
                continue
            cost = dist / (1.0 + gap_s * 7.0) + cfg.w_app * cosdist(m.gallery, t.gallery)
            if cost < best_cost:
                best, best_cost = m, cost
        if best is not None:
            best.history += t.history
            best.gallery = t.gallery if best.gallery is None else 0.5 * (best.gallery + t.gallery) if t.gallery is not None else best.gallery
        else:
            merged.append(t)
    # Drop fragments that never became a player (people walking through, short false positives).
    return [m for m in merged if len([r for r in m.history if r.det is not None]) >= cfg.fps * 1.0]


def drop_jumps(t: Track, window: int = 9, max_dev_m: float = 0.5) -> int:
    """
    Offline clean-up: a detection that sits well off the player's own smoothed path for a frame or
    two is almost always a neighbour's detection grabbed during an occlusion. Drop it (the overlay
    interpolates across) and mark the frame as lower identity confidence. Returns how many were dropped.
    """
    idx = [i for i, r in enumerate(t.history) if r.det is not None]
    if len(idx) < window:
        return 0
    pts = np.array([t.history[i].court for i in idx])
    half = window // 2
    dropped = 0
    for k, i in enumerate(idx):
        lo, hi = max(0, k - half), min(len(idx), k + half + 1)
        med = np.median(pts[lo:hi], axis=0)
        r0 = t.history[i]
        if np.linalg.norm(pts[k] - med) > max_dev_m or (r0.ambiguous and np.linalg.norm(pts[k] - med) > max_dev_m * 0.4):
            r = t.history[i]
            t.history[i] = FrameRecord(r.frame, None, med, 0.5)
            dropped += 1
    return dropped
