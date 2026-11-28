"""
Synthetic 3v3 half-court run with ground truth.

Used for (1) the sample game shipped in the app, clearly marked as sample data, and
(2) testing the event logic: run events.py on the simulated tracking and compare with
the true events.
"""
from __future__ import annotations

import math
import random
from dataclasses import dataclass, field

import numpy as np

from .court import FIBA, Court

FPS = 30
DT = 1.0 / FPS

# COCO-17 joint heights as a fraction of body height
HEAD = 0.93


@dataclass
class SimPlayer:
    id: str
    name: str
    team: str
    height: float
    pos: np.ndarray
    vel: np.ndarray = field(default_factory=lambda: np.zeros(2))
    facing: float = math.pi / 2
    phase: float = 0.0
    target: np.ndarray | None = None
    pose: str = "run"  # run | shoot | hold
    pose_t: float = 0.0
    # individual look (BGR): real teammates share a shirt colour, not everything else
    shirt: tuple = (240, 240, 240)
    shorts: tuple = (40, 40, 40)
    skin: tuple = (120, 160, 205)
    shoes: tuple = (30, 30, 30)


@dataclass
class Flight:
    kind: str  # pass | shot | bounce | blocked
    start: np.ndarray
    end: np.ndarray
    t0: float
    dur: float
    apex: float
    target_id: str | None = None
    shooter_id: str | None = None
    made: bool = False


@dataclass
class TruthEvent:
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


@dataclass
class Frame:
    t: float
    joints: dict[str, np.ndarray]  # player id -> (18,3): 17 COCO + head top
    feet: dict[str, np.ndarray]
    ball: np.ndarray


class Sim:
    def __init__(self, seed: int = 7, duration: float = 45.0, court: Court = FIBA):
        self.rng = random.Random(seed)
        self.court = court
        self.duration = duration
        self.rim = np.array([0.0, court.ring_y])
        names = [("a1", "Jamal", "A"), ("a2", "Theo", "A"), ("a3", "Kai", "A"), ("b1", "Marcus", "B"), ("b2", "Leo", "B"), ("b3", "Dev", "B")]
        spots = [(-4.5, 6.5), (0.5, 8.6), (5.5, 3.5), (-3.5, 5.5), (0.5, 7.4), (4.5, 3.0)]
        skins = [(90, 120, 160), (120, 160, 205), (60, 85, 120), (140, 175, 215), (75, 105, 140), (110, 150, 190)]
        shorts = [(40, 40, 40), (150, 90, 30), (60, 60, 60), (30, 30, 120), (90, 90, 90), (20, 60, 20)]
        shoes = [(245, 245, 245), (20, 20, 20), (0, 140, 255), (200, 200, 200), (30, 30, 30), (255, 120, 0)]
        shirts = {"A": [(242, 242, 242), (225, 230, 236), (236, 236, 222)], "B": [(70, 40, 200), (60, 30, 175), (80, 55, 215)]}
        self.players = {}
        for i, (pid, name, team) in enumerate(names):
            self.players[pid] = SimPlayer(
                pid, name, team, self.rng.uniform(1.78, 2.02), np.array(spots[i], float),
                shirt=shirts[team][i % 3], shorts=shorts[i], skin=skins[i], shoes=shoes[i],
            )
        self.offense = "A"
        self.holder: str | None = "a2"
        self.flight: Flight | None = None
        self.hold_until = 1.2
        self.loose: np.ndarray | None = None
        self.last_pass: tuple[str, float] | None = None  # (passer, time ball was caught)
        self.possession_start = 0.0
        self.check_until = 0.0
        self.events: list[TruthEvent] = []
        self.score = {"A": 0, "B": 0}
        self.frames: list[Frame] = []
        self.t = 0.0
        self.passes = 0

    # --- helpers -------------------------------------------------------------------------
    def team(self, team: str):
        return [p for p in self.players.values() if p.team == team]

    def other(self, team: str) -> str:
        return "B" if team == "A" else "A"

    def defender_of(self, pid: str) -> SimPlayer:
        p = self.players[pid]
        idx = [q.id for q in self.team(p.team)].index(pid)
        return self.team(self.other(p.team))[idx]

    def new_spot(self) -> np.ndarray:
        a = self.rng.uniform(5, 175)
        d = self.rng.choice([self.rng.uniform(2.0, 5.0), self.rng.uniform(5.0, 6.4), self.rng.uniform(6.9, 7.6)])
        r = math.radians(a)
        x, y = d * math.cos(r), self.court.ring_y + d * math.sin(r)
        return np.array([max(-7.0, min(7.0, x)), max(0.4, min(9.5, y))])

    def hand_pos(self, p: SimPlayer) -> np.ndarray:
        f = np.array([math.cos(p.facing), math.sin(p.facing)])
        if p.pose == "shoot":
            xy = p.pos + f * 0.15
            return np.array([xy[0], xy[1], p.height * 1.12])
        xy = p.pos + f * 0.35
        return np.array([xy[0], xy[1], p.height * 0.5])

    # --- simulation step -------------------------------------------------------------------
    def step(self):
        t = self.t
        off = self.offense
        # targets
        for p in self.team(off):
            if p.target is None or self.rng.random() < DT / 2.5:
                p.target = self.new_spot()
        for d in self.team(self.other(off)):
            idx = [q.id for q in self.team(self.other(off))].index(d.id)
            man = self.team(off)[idx]
            to_rim = self.rim - man.pos
            n = np.linalg.norm(to_rim) or 1
            d.target = man.pos + to_rim / n * min(1.3, n * 0.35)
        if self.loose is not None:
            # nearest two players crash the ball
            near = sorted(self.players.values(), key=lambda q: np.linalg.norm(q.pos - self.loose[:2]))[:2]
            for q in near:
                q.target = self.loose[:2].copy()
        if t < self.check_until and self.holder:
            self.players[self.holder].target = np.array([0.3, 8.8])

        for p in self.players.values():
            if p.pose == "shoot" and t - p.pose_t < 0.7:
                p.vel *= 0.6
            else:
                p.pose = "hold" if p.id == self.holder else "run"
                desired = p.target - p.pos
                dist = np.linalg.norm(desired)
                speed = min(4.2, dist * 1.6)
                want = desired / dist * speed if dist > 1e-3 else np.zeros(2)
                p.vel += (want - p.vel) * min(1.0, DT * 4)
            p.pos = p.pos + p.vel * DT
            p.pos[0] = max(-7.3, min(7.3, p.pos[0]))
            p.pos[1] = max(0.3, min(10.5, p.pos[1]))
            sp = np.linalg.norm(p.vel)
            if p.id == self.holder or (self.flight and self.flight.kind == "shot"):
                look = self.rim - p.pos
            else:
                look = p.vel if sp > 0.3 else self.rim - p.pos
            p.facing = math.atan2(look[1], look[0])
            p.phase += sp * DT * 3.2

        # separate overlapping players a little
        ps = list(self.players.values())
        for i in range(len(ps)):
            for j in range(i + 1, len(ps)):
                dv = ps[i].pos - ps[j].pos
                dd = np.linalg.norm(dv)
                if 0 < dd < 0.55:
                    push = dv / dd * (0.55 - dd) / 2
                    ps[i].pos += push
                    ps[j].pos -= push

        self.update_ball()
        self.record()
        self.t += DT

    def update_ball(self):
        t = self.t
        if self.flight:
            fl = self.flight
            u = (t - fl.t0) / fl.dur
            if u >= 1:
                self.land(fl)
            return
        if self.loose is not None:
            for p in self.players.values():
                if np.linalg.norm(p.pos - self.loose[:2]) < 0.5:
                    self.rebound(p)
                    return
            return
        if self.holder is None or t < self.hold_until or t < self.check_until:
            return
        h = self.players[self.holder]
        shoot = self.passes >= 1 and (self.rng.random() < 0.55 or t - self.possession_start > 5)
        if shoot:
            self.shoot(h)
        else:
            mates = [p for p in self.team(h.team) if p.id != h.id]
            self.pass_to(h, self.rng.choice(mates))

    def pass_to(self, h: SimPlayer, r: SimPlayer):
        start = self.hand_pos(h)
        end = self.hand_pos(r) + np.append(r.vel * 0.5, 0)
        self.flight = Flight("pass", start, end, self.t, max(0.35, np.linalg.norm(end[:2] - start[:2]) / 11), 0.4, target_id=r.id, shooter_id=h.id)
        self.flight.made = self.rng.random() < 0.12  # reused flag: intercepted
        self.holder = None

    def shoot(self, h: SimPlayer):
        h.pose, h.pose_t = "shoot", self.t
        d = self.court.dist_to_ring(*h.pos)
        defender = self.defender_of(h.id)
        contest = np.linalg.norm(defender.pos - h.pos)
        start = self.hand_pos(h)
        if contest < 1.4 and self.rng.random() < 0.18:
            # blocked: ball knocked down a couple of metres away
            end = np.array([h.pos[0] + self.rng.uniform(-2, 2), h.pos[1] + self.rng.uniform(0.5, 2.5), 0.3])
            self.flight = Flight("blocked", start, end, self.t + 0.25, 0.7, 0.5, shooter_id=h.id, target_id=defender.id)
        else:
            p_make = max(0.15, 0.68 - 0.055 * d - (0.12 if contest < 1.2 else 0))
            made = self.rng.random() < p_make
            if made:
                end = np.array([0.0, self.court.ring_y, self.court.ring_h - 0.3])  # through the ring
            else:
                # off the front, back or side of the rim, never through the middle
                a = self.rng.uniform(0, 2 * math.pi)
                r = self.court.ring_d / 2 + self.rng.uniform(0.12, 0.3)
                end = np.array([r * math.cos(a), self.court.ring_y + r * math.sin(a), self.court.ring_h + 0.05])
            self.flight = Flight("shot", start, end, self.t + 0.25, 0.9 + d * 0.05, 1.6 + d * 0.12, shooter_id=h.id, made=made)
        self.holder = None

    def land(self, fl: Flight):
        self.flight = None
        if fl.kind == "pass":
            r = self.players[fl.target_id]
            if fl.made:  # intercepted by the receiver's defender
                d = self.defender_of(r.id)
                self.events.append(TruthEvent(self.t, "STEAL", d.id, d.team, related=fl.shooter_id))
                self.events.append(TruthEvent(self.t, "TURNOVER", fl.shooter_id, self.players[fl.shooter_id].team))
                self.change_possession(d.id, check=True)
            else:
                self.holder = r.id
                self.passes += 1
                self.last_pass = (fl.shooter_id, self.t)
                self.hold_until = self.t + self.rng.uniform(0.4, 1.2)
            return
        if fl.kind == "blocked":
            s = self.players[fl.shooter_id]
            self.record_shot(s, False)
            self.events.append(TruthEvent(self.t - 0.6, "BLOCK", fl.target_id, self.players[fl.target_id].team, related=s.id))
            self.loose = fl.end.copy()
            return
        if fl.kind == "shot":
            s = self.players[fl.shooter_id]
            pts = self.record_shot(s, fl.made)
            if fl.made:
                if self.last_pass and self.t - self.last_pass[1] < 3.0 + fl.dur and self.last_pass[0] != s.id:
                    self.events.append(TruthEvent(self.t, "ASSIST", self.last_pass[0], s.team, related=s.id))
                self.score[s.team] += pts
                d = self.team(self.other(s.team))[0]
                self.flight = Flight("bounce", fl.end, np.array([0.0, self.court.ring_y + 0.2, 0.15]), self.t, 0.45, 0.0)
                self.change_possession(d.id, check=True)
            else:
                a = self.rng.uniform(20, 160)
                r = self.rng.uniform(1.2, 3.5)
                end = np.array([r * math.cos(math.radians(a)), self.court.ring_y + r * math.sin(math.radians(a)), 0.3])
                # bounce up and away from where it hit, never back over the ring
                self.flight = Flight("bounce", fl.end, end, self.t, 0.8, 0.6)
            return
        if fl.kind == "bounce":
            if self.holder is None:
                self.loose = fl.end.copy()

    def record_shot(self, s: SimPlayer, made: bool) -> int:
        beyond = self.court.beyond_arc(*s.pos)
        pts = 3 if beyond else 2
        self.events.append(TruthEvent(s.pose_t, "SHOT", s.id, s.team, made=made, points=pts, beyond_arc=beyond, court_xy=(float(s.pos[0]), float(s.pos[1]))))
        return pts

    def rebound(self, p: SimPlayer):
        offensive = p.team == self.offense
        self.events.append(TruthEvent(self.t, "REBOUND", p.id, p.team, offensive=offensive))
        self.loose = None
        if offensive:
            self.holder = p.id
            self.hold_until = self.t + 0.8
            self.passes = 1  # allow a putback
            self.last_pass = None
        else:
            self.change_possession(p.id, check=True)

    def change_possession(self, new_holder: str, check: bool):
        self.offense = self.players[new_holder].team
        self.holder = new_holder
        self.passes = 0
        self.last_pass = None
        self.possession_start = self.t
        self.check_until = self.t + (1.6 if check else 0)
        self.hold_until = self.check_until + 0.4
        for p in self.players.values():
            p.target = None

    # --- body + ball geometry --------------------------------------------------------------
    def skeleton(self, p: SimPlayer) -> np.ndarray:
        H = p.height
        f = np.array([math.cos(p.facing), math.sin(p.facing), 0])
        r = np.array([math.sin(p.facing), -math.cos(p.facing), 0])
        up = np.array([0, 0, 1.0])
        base = np.array([p.pos[0], p.pos[1], 0])
        sp = min(1.0, np.linalg.norm(p.vel) / 3.5)
        sw = math.sin(p.phase) * 0.28 * H * sp
        bob = abs(math.sin(p.phase)) * 0.02 * H * sp
        J = lambda fwd, side, h: base + f * fwd + r * side + up * (h + bob)  # noqa: E731
        sh, hp = 0.115 * H, 0.06 * H
        joints = [
            J(0.06 * H, 0, HEAD * H),  # nose
            J(0.05 * H, -0.02 * H, 0.95 * H),
            J(0.05 * H, 0.02 * H, 0.95 * H),
            J(0.0, -0.045 * H, 0.94 * H),
            J(0.0, 0.045 * H, 0.94 * H),
            J(0, -sh, 0.81 * H),  # l shoulder (left = -right)
            J(0, sh, 0.81 * H),
        ]
        if p.pose == "shoot":
            joints += [J(0.12 * H, -0.12 * H, 0.98 * H), J(0.12 * H, 0.12 * H, 0.98 * H), J(0.1 * H, -0.05 * H, 1.12 * H), J(0.1 * H, 0.05 * H, 1.12 * H)]
        elif p.pose == "hold":
            joints += [J(0.08 * H, -0.17 * H, 0.62 * H), J(0.08 * H, 0.17 * H, 0.62 * H), J(0.2 * H, -0.08 * H, 0.52 * H), J(0.2 * H, 0.08 * H, 0.52 * H)]
        else:
            joints += [J(-sw * 0.35, -0.14 * H, 0.63 * H), J(sw * 0.35, 0.14 * H, 0.63 * H), J(-sw * 0.6 + 0.05 * H, -0.13 * H, 0.47 * H), J(sw * 0.6 + 0.05 * H, 0.13 * H, 0.47 * H)]
        joints += [
            J(0, -hp, 0.52 * H),
            J(0, hp, 0.52 * H),
            J(sw * 0.5, -hp * 1.05, 0.28 * H),
            J(-sw * 0.5, hp * 1.05, 0.28 * H),
            J(sw, -hp * 1.1, 0.04 * H),
            J(-sw, hp * 1.1, 0.04 * H),
            J(0, 0, 1.0 * H),  # head top (not a COCO joint; used for the box)
        ]
        return np.array(joints)

    def ball_pos(self) -> np.ndarray:
        if self.flight:
            fl = self.flight
            u = max(0.0, min(1.0, (self.t - fl.t0) / fl.dur))
            if self.t < fl.t0:
                return self.hand_pos(self.players[fl.shooter_id])
            p = fl.start + (fl.end - fl.start) * u
            p[2] += 4 * fl.apex * u * (1 - u)
            return p
        if self.loose is not None:
            return self.loose
        if self.holder:
            h = self.players[self.holder]
            hp = self.hand_pos(h)
            if h.pose != "shoot" and np.linalg.norm(h.vel) > 0.5:  # dribble
                hp[2] = 0.15 + abs(math.sin(self.t * 7)) * (hp[2] - 0.15)
            return hp
        return np.array([0.0, 5.0, 0.2])

    def record(self):
        joints = {pid: self.skeleton(p) for pid, p in self.players.items()}
        feet = {pid: p.pos.copy() for pid, p in self.players.items()}
        self.frames.append(Frame(self.t, joints, feet, self.ball_pos()))

    def run(self) -> "Sim":
        while self.t < self.duration:
            self.step()
        return self
