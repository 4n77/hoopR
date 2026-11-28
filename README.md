# RUNBACK

Computer-vision basketball stats for pickup games and solo shooting. Green O = made, red X = missed.

```
mobile/    Expo (SDK 58) React Native app, TypeScript, Expo Router
pipeline/  Python game pipeline: pose detection, court-space tracking, events -> game bundle
ml/        Training kit for the on-device solo detector (ball / rim / person)
```

## Status

| Area | State |
|---|---|
| Design system (condensed Bricolage Grotesque display + text cuts, dark theme with orange brand, green/red make/miss, 14-zone hot-zone heat map, O/X marks, count-up, tables, line charts) | Done |
| Navigation (GAMES / SHOOT / ROSTER / ME, central + action) | Done |
| Solo shooting: setup, all 8 drills incl. custom builder, calibration (ring + 2–4 points, arc overlay check), live HUD, voice callouts + voice commands, summary, share card, history, trends, personal bests | Done |
| Solo on-device tracking pipeline (VisionCamera v5 frame output → TFLite → shot tracker → homography → zones) | Done in code; **needs a trained detector model** (see `ml/README.md`). Without one the HUD logs manually and says so. |
| Roster profiles with consent, player page (shooting career), privacy screen, settings, delete / erase | Done |
| Game playback: video with toggleable tracking overlay (boxes, skeletons, names, ball trail, 2K-style focus ring, follow cam), player switching, live stat HUD (PTS, REB, AST, STL, BLK, FG, FG%, 2PT, 3PT, 3P%, TO, +/-), plays with seek, live shot chart, box score, court view, review queue | Done (sample game in app; import processed games) |
| Game pipeline: YOLO pose + court-space tracker + events, CLI producing the bundle | Done, benchmarked on simulated games (see `pipeline/README.md`). Not yet run on real footage or deployed to a GPU backend. |
| In-app upload to cloud processing, WHO'S WHO, profile matching | Next |

## Run

```bash
cd mobile
npm install
npm test            # domain logic: geometry, homography, zones, drills, summaries, tracker, store
npm run typecheck
npx expo lint
npx expo run:ios    # or run:android — a development build is required (VisionCamera, TFLite, speech)
npx expo start --web  # UI preview; camera tracking is native-only
```

## Where things live

- `mobile/src/design` — tokens and components. Fonts are instanced from Bricolage Grotesque (OFL, see `mobile/assets/fonts`).
- `mobile/src/domain` — pure, tested logic: `court.ts` (FIBA / NBA geometry), `homography.ts`,
  `zones.ts`, `courtZones.ts` (14 shooting zones + heat ratings), `shooting/drills.ts`, `shooting/summary.ts`, `shooting/tracker.ts`.
- `mobile/src/vision` — camera stage, frame preprocessing worklet, YOLO decoding.
- `mobile/src/data` — offline store: SQLite on device, localStorage on web.
- `mobile/src/app` — screens (Expo Router).

Rule throughout: if unsure, flag it. Low-confidence auto shots are marked, unplaced shots are counted
but not plotted, and nothing is invented.
