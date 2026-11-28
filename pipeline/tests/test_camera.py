import numpy as np

from runback.camera import camera_from_homography, pixels_per_metre_up
from runback.render import default_camera


def test_recovers_vertical_scale_from_floor_homography():
    cam = default_camera()
    P = camera_from_homography(cam.floor_homography_normalised(), cam.w, cam.h)
    assert P is not None
    for x, y in [(0, 3), (-4, 6), (5, 1.5)]:
        truth_a, _ = cam.project(np.array([[x, y, 0.0], [x, y, 1.0]]))
        truth = np.linalg.norm(truth_a[0] - truth_a[1])
        assert abs(pixels_per_metre_up(P, x, y) - truth) / truth < 0.01


def test_ball_size_from_calibration_matches_camera():
    """Apparent ball width from the recovered camera equals the width seen by the true camera."""
    from runback.camera import sphere_diameter_px

    cam = default_camera()
    P = camera_from_homography(cam.floor_homography_normalised(), cam.w, cam.h)
    for x, y, z in [(0, 3, 1.0), (-4, 6, 0.12), (5, 1.5, 2.5)]:
        X = np.array([x, y, z])
        v = np.cross(X - cam.pos, [0, 0, 1.0])
        v = v / np.linalg.norm(v) * 0.12
        uv, _ = cam.project(np.array([X + v, X - v]))
        truth = np.linalg.norm(uv[0] - uv[1])
        assert abs(sphere_diameter_px(P, x, y, z) - truth) / truth < 0.01
