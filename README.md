# RUNBACK

Computer-vision basketball stats for pickup games and solo shooting. Green O = made, red X = missed.

```
mobile/   Expo (SDK 58) React Native app, TypeScript, Expo Router
ml/       Training kit for the on-device solo detector (ball / rim / person)
```

## Status

| Area | State |
|---|---|
| Design system (condensed Bricolage Grotesque display + text cuts, dark theme with orange brand, green/red make/miss, 14-zone hot-zone heat map, O/X marks, count-up, tables, line charts) | Done |
| Navigation (GAMES / SHOOT / ROSTER / ME, central + action) | Done |
| Solo shooting: setup, all 8 drills incl. custom builder, calibration (ring + 2–4 points, arc overlay check), live HUD, voice callouts + voice commands, summary, share card, history, trends, personal bests | Done |
| Solo on-device tracking pipeline (VisionCamera v5 frame output → TFLite → shot tracker → homography → zones) | Done in code; **needs a trained detector model** (see `ml/README.md`). Without one the HUD logs manually and says so. |
| Roster profiles with consent, player page (shooting career), privacy screen, settings, delete / erase | Done |
| Game mode (upload, cloud pipeline, WHO'S WHO, box score, review queue) | Next. `UPLOAD GAME` currently explains this. |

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
