"""Event detection against simulator ground truth."""
from collections import defaultdict

import pytest

from runback.camera import camera_from_homography
from runback.events import EventConfig, infer_events
from runback.render import default_camera
from runback.sim import Sim
from runback.simio import truth_series

TYPES = ["SHOT", "REBOUND", "ASSIST", "STEAL", "TURNOVER", "BLOCK"]


def match(truth, found, tol=1.2):
    """Greedy match by type, player and time. Returns per-type (tp, fn, fp) and shot make/miss agreement."""
    used = set()
    stats = defaultdict(lambda: [0, 0, 0])
    made_ok = made_total = 0
    for t in sorted(truth, key=lambda e: e.t):
        cands = [(abs(f.t - t.t), i) for i, f in enumerate(found) if i not in used and f.type == t.type and f.player_id == t.player_id and abs(f.t - t.t) <= tol]
        if cands:
            _, i = min(cands)
            used.add(i)
            stats[t.type][0] += 1
            if t.type == "SHOT":
                made_total += 1
                made_ok += int(bool(found[i].made) == bool(t.made))
        else:
            stats[t.type][1] += 1
    for i, f in enumerate(found):
        if i not in used:
            stats[f.type][2] += 1
    return stats, made_ok, made_total


SEEDS = [3, 7, 12, 21]


def run_seed(seed):
    sim = Sim(seed=seed, duration=60).run()
    cam = default_camera()
    players, ball, size, rim = truth_series(sim, cam, seed=seed)
    P = camera_from_homography(cam.floor_homography_normalised(), cam.w, cam.h)
    return sim, infer_events(players, ball, rim, EventConfig(fps=30), ball_size=size, P=P)


@pytest.fixture(scope="module")
def games():
    return [run_seed(s) for s in SEEDS]


REVIEW = 0.7  # same threshold as the app (mobile/src/domain/game/types.ts)


def score(sim, found_all):
    found = [e for e in found_all if e.confidence >= REVIEW]
    review = [e for e in found_all if e.confidence < REVIEW]
    stats, made_ok, made_total = match(sim.events, found)
    rstats, _, _ = match(sim.events, review)
    tp = sum(stats[k][0] for k in TYPES)
    fp = sum(stats[k][2] for k in TYPES)
    flagged = sum(rstats[k][0] for k in TYPES)
    return tp, fp, flagged, len(sim.events), len(review), len(found_all), made_ok, made_total, stats


def test_event_accuracy(games):
    """
    Four simulated 60-second 3v3 games, scored the way the app uses events: anything at or above 0.7
    confidence is counted automatically and must be right; lower ones go to review for a person.
    """
    TP = FP = FLAG = TRUTH = REV = ALL = MOK = MT = 0
    for seed, (sim, found) in zip(SEEDS, games):
        tp, fp, flagged, truth, rev, n, mok, mt, stats = score(sim, found)
        print(f"\ngame {seed}: auto precision {tp / max(1, tp + fp):.2f}, found or flagged {(tp + flagged) / max(1, truth):.2f}, review {rev}/{n}, make/miss {mok}/{mt} | " + " ".join(f"{k} {stats[k][0]}/{stats[k][0] + stats[k][1]}" for k in TYPES))
        TP, FP, FLAG, TRUTH, REV, ALL, MOK, MT = TP + tp, FP + fp, FLAG + flagged, TRUTH + truth, REV + rev, ALL + n, MOK + mok, MT + mt
    precision = TP / max(1, TP + FP)
    recall = (TP + FLAG) / max(1, TRUTH)
    print(f"ALL: auto-counted precision {precision:.2f}, found or flagged {recall:.2f}, review {REV}/{ALL}, make/miss {MOK}/{MT}")
    assert precision >= 0.88
    assert recall >= 0.88
    assert REV <= 0.2 * ALL
    assert MOK / max(1, MT) >= 0.95


def test_score_close_to_truth(games):
    for sim, found in games:
        pts = defaultdict(int)
        for e in found:
            if e.type == "SHOT" and e.made:
                pts[e.team] += e.points
        for team in ("A", "B"):
            assert abs(pts[team] - sim.score[team]) <= 3, f"team {team}: {pts[team]} vs {sim.score[team]}"
