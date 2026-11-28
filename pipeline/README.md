# RUNBACK game pipeline

Turns a pickup-game video into the bundle the app plays back: every player tracked with a box,
a 17-point pose and their spot on the court; the ball; and events (shots made/missed, rebounds,
assists, steals, blocks, turnovers), each with a confidence. Anything under 0.7 goes to the app's
review queue instead of being counted.

```bash
pip install -r requirements.txt
python -m runback.run --video game.mp4 --calibration calib.json --players 6 --out game.json
pytest -q          # tracking + event benchmarks on simulated games
```

Import `game.json` (and the video) from the GAMES tab.

## How identities stay locked

| Problem | What the tracker does |
|---|---|
| Players overlap on screen in the paint | Associates in **court metres** (via the calibration), not pixels |
| Teammates in the same shirt | Appearance from **head, shorts, legs/shoes**, plus **body height** recovered from the calibrated camera |
| Someone behind someone else | Samples colour only from the **visible** part of each player; hidden players are predicted, not re-guessed |
| Opponents guarding each other | **Never** hands a track to the other team |
| Two teammates tangle and split | Freezes appearance while close, **re-checks the pair** after they separate |
| Brief detection failures | Joint assignment over all live tracks, 3 s re-acquire window, **offline stitching** of broken tracklets |
| Spectators, people walking past | Identities capped at the player count, off-court and ignore-zone detections dropped |

Every frame carries an identity confidence; it drops while a player is predicted or tangled, and
the app shows it (dashed box, `?` on the tag).

## Benchmarks (simulated 3v3, `pytest -q -s`)

Simulated games are rendered through a calibrated camera with realistic detector noise
(jittered boxes and joints, 3–8 % missed detections, occluded players dropped).

- Identity: 99.7–99.9 % of detections on the right player; longest stretch on the wrong player: 1 frame.
- Events (4 games): 93 % of auto-counted events correct; 91 % of real events found or flagged for review;
  ~9 % of events sent to review; 34/35 shots with the right make/miss.

These are simulator numbers. Real footage brings motion blur, lighting and camera shake; the
same tests should be repeated on labelled real games before trusting the figures.

## Files

- `runback/tracker.py` — court-space multi-player tracker
- `runback/appearance.py`, `prepare.py` — appearance, team, height, occlusion handling
- `runback/events.py` — possession, shots, rebounds, assists, steals, blocks
- `runback/detect.py` — YOLO pose + ball detectors; `run.py` — CLI; `process.py` — the pipeline
- `runback/sim.py`, `render.py`, `synth.py` — simulator used for tests and the app's sample game
