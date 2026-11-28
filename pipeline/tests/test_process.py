"""End to end: simulated detections -> tracker -> events -> bundle the app can load."""
import json

import numpy as np

from runback.process import process
from runback.render import default_camera
from runback.sim import Sim
from runback.synth import synth_frames


def test_pipeline_writes_a_valid_bundle(tmp_path):
    sim = Sim(seed=5, duration=15).run()
    cam = default_camera()

    def frames():
        for fi, img, dets, _ in synth_frames(sim, cam, seed=5):
            uv, _ = cam.project(sim.frames[fi].ball[None, :])
            yield fi, img, dets, uv[0], 12.0

    out = tmp_path / "game.json"
    doc, tracks, labels, _ = process(frames(), court_to_image=cam.floor_homography_normalised(), fps=30, width=cam.w, height=cam.h, players=6, out_path=str(out), game_id="t", title="T")
    data = json.loads(out.read_text())
    assert data["version"] == 1
    assert len(data["players"]) == 6
    assert sorted(p["team"] for p in data["players"]) == ["A", "A", "A", "B", "B", "B"]
    for t in data["tracks"]:
        n = len(t["idConf"])
        assert len(t["box"]) == 4 * n and len(t["court"]) == 2 * n and len(t["kp"]) == 51 * n
        visible = sum(1 for i in range(n) if t["box"][4 * i] is not None)
        assert visible / n > 0.9
    for e in data["events"]:
        assert 0 <= e["confidence"] <= 1
        assert e["playerId"] in {p["id"] for p in data["players"]}
    assert np.isclose(data["video"]["durationMs"], 15000, atol=100)
