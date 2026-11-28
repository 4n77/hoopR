"""FIBA / NBA half-court geometry in metres. Same convention as mobile/src/domain/court.ts:
origin = centre of baseline, +x = shooter's right facing the ring, +y = into the court."""
from __future__ import annotations

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Court:
    width: float = 15.0
    half_length: float = 14.0
    ring_y: float = 1.575
    three_r: float = 6.75
    corner_x: float = 6.6
    lane_w: float = 4.9
    ft_y: float = 5.8
    ft_r: float = 1.8
    backboard_y: float = 1.2
    backboard_w: float = 1.8
    ring_d: float = 0.45
    ring_h: float = 3.05

    @property
    def corner_break_y(self) -> float:
        return self.ring_y + math.sqrt(max(0.0, self.three_r**2 - self.corner_x**2))

    def dist_to_ring(self, x: float, y: float) -> float:
        return math.hypot(x, y - self.ring_y)

    def beyond_arc(self, x: float, y: float) -> bool:
        if y <= self.corner_break_y:
            return abs(x) >= self.corner_x
        return self.dist_to_ring(x, y) >= self.three_r

    def three_line(self, n: int = 48) -> list[tuple[float, float]]:
        b = self.corner_break_y - self.ring_y
        a0 = math.atan2(b, -self.corner_x)
        a1 = math.atan2(b, self.corner_x)
        pts = [(-self.corner_x, 0.0)]
        for i in range(n + 1):
            a = a0 + (a1 - a0) * i / n
            pts.append((self.three_r * math.cos(a), self.ring_y + self.three_r * math.sin(a)))
        pts.append((self.corner_x, 0.0))
        return pts


FIBA = Court()


LANDMARKS = {
    "BASELINE_LEFT_CORNER": lambda c: (-c.width / 2, 0.0),
    "BASELINE_RIGHT_CORNER": lambda c: (c.width / 2, 0.0),
    "LANE_LEFT_BASELINE": lambda c: (-c.lane_w / 2, 0.0),
    "LANE_RIGHT_BASELINE": lambda c: (c.lane_w / 2, 0.0),
    "FT_LINE_LEFT": lambda c: (-c.lane_w / 2, c.ft_y),
    "FT_LINE_RIGHT": lambda c: (c.lane_w / 2, c.ft_y),
    "TOP_OF_KEY": lambda c: (0.0, c.ring_y + c.three_r),
    "CORNER_THREE_LEFT": lambda c: (-c.corner_x, 0.0),
    "CORNER_THREE_RIGHT": lambda c: (c.corner_x, 0.0),
}
