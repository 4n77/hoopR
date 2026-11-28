"""Tracking accuracy on a simulated 3v3 with occlusions, dropped detections and identical team shirts."""
from collections import Counter, defaultdict

import numpy as np
import pytest

from runback.camera import camera_from_homography
from runback.prepare import fit_teams, prepare
from runback.render import default_camera
from runback.sim import Sim
from runback.synth import synth_frames
from runback.tracker import CourtTracker, TrackerConfig


def run_tracking(seed: int, seconds: float, **noise):
    sim = Sim(seed=seed, duration=seconds).run()
    cam = default_camera()
    img2court = np.linalg.inv(cam.floor_homography_normalised())
    P = camera_from_homography(cam.floor_homography_normalised(), cam.w, cam.h)
    frames = list(synth_frames(sim, cam, seed=seed, **noise))
    teams = fit_teams([(img, dets) for _, img, dets, _ in frames[:60]])
    tr = CourtTracker(TrackerConfig(fps=30, max_players=6))
    det_truth = {}
    for fi, img, dets, truth in frames:
        prepare(dets, img, img2court, teams, P)
        for d, pid in zip(dets, truth):
            det_truth[id(d)] = pid
        tr.update(fi, dets)
    tracks = tr.finish()
    return sim, tracks, det_truth, teams


@pytest.fixture(scope="module", params=[7, 21])
def result(request):
    return run_tracking(request.param, 20)


@pytest.fixture(scope="module")
def hard():
    """Twice the missed detections and noisier keypoints."""
    return run_tracking(12, 20, drop=0.08, kp_noise=4.0)


def identity_stats(tracks, det_truth):
    """For each output track, its majority ground-truth player; count frames labelled otherwise."""
    total = wrong = 0
    owner = {}
    switches = 0
    for t in tracks:
        ids = [det_truth[id(r.det)] for r in t.history if r.det is not None]
        if not ids:
            continue
        maj = Counter(ids).most_common(1)[0][0]
        owner[t.id] = maj
        total += len(ids)
        wrong += sum(1 for i in ids if i != maj)
        switches += sum(1 for a, b in zip(ids, ids[1:]) if a != b)
    return total, wrong, owner, switches


def longest_wrong_run(tracks, det_truth) -> int:
    """Longest stretch (frames) a track spends on the wrong player: a sustained ID swap."""
    worst = 0
    for t in tracks:
        recs = [r for r in t.history if r.det is not None]
        if not recs:
            continue
        maj = Counter(det_truth[id(r.det)] for r in recs).most_common(1)[0][0]
        run = 0
        for r in recs:
            run = run + 1 if det_truth[id(r.det)] != maj else 0
            worst = max(worst, run)
    return worst


def test_teams_are_separated(result):
    _, _, _, teams = result
    assert teams.reliable


def test_one_track_per_player(result):
    sim, tracks, det_truth, _ = result
    _, _, owner, _ = identity_stats(tracks, det_truth)
    assert len(tracks) == len(sim.players), f"{len(tracks)} tracks for {len(sim.players)} players"
    assert sorted(owner.values()) == sorted(sim.players), "every player owns exactly one track"


def test_identity_accuracy(result):
    _, tracks, det_truth, _ = result
    total, wrong, _, switches = identity_stats(tracks, det_truth)
    acc = 1 - wrong / total
    worst = longest_wrong_run(tracks, det_truth)
    print(f"identity accuracy {acc:.4f} over {total} detections, {switches // 2} brief flips, longest wrong run {worst} frames")
    assert acc > 0.99
    assert worst < 15, "no identity stays on the wrong player for half a second"


def test_hard_conditions(hard):
    sim, tracks, det_truth, _ = hard
    total, wrong, owner, _ = identity_stats(tracks, det_truth)
    worst = longest_wrong_run(tracks, det_truth)
    print(f"hard: identity accuracy {1 - wrong / total:.4f}, longest wrong run {worst} frames, {len(tracks)} tracks")
    assert len(tracks) == len(sim.players)
    assert 1 - wrong / total > 0.98
    assert worst < 15


def test_coverage(result):
    """Interpolating ambiguous frames must not hide most of the game."""
    sim, tracks, det_truth, _ = result
    kept = sum(1 for t in tracks for r in t.history if r.det is not None)
    assert kept / len(det_truth) > 0.9


def test_positions_are_accurate(result):
    sim, tracks, det_truth, _ = result
    errs = []
    for t in tracks:
        for r in t.history:
            if r.det is None:
                continue
            truth = sim.frames[r.frame].feet[det_truth[id(r.det)]]
            errs.append(np.linalg.norm(r.court - truth))
    print(f"court position error median {np.median(errs):.2f}m p95 {np.percentile(errs, 95):.2f}m")
    assert np.median(errs) < 0.3
