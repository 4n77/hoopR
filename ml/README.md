# RUNBACK models

## `solo-detector/` — on-device ball / rim / person detector (solo shooting)

Solo mode runs fully on the phone. The camera feeds a small YOLO-style detector (TFLite via
`react-native-fast-tflite`, Core ML delegate on iOS, GPU delegate on Android). Its boxes go into the
shot tracker (`mobile/src/domain/shooting/tracker.ts`), which decides made / missed and where the
shot came from.

**The trained weights are not in this repo.** Until a model is added, the app says `NO DETECTOR`
and falls back to manual logging. It never invents shots.

### Data

Label frames from phone footage of real outdoor and indoor courts, filmed the way the app tells
users to (behind the shooter or side-on, ring and floor in frame). Three classes:

| id | class  | what to box |
|----|--------|-------------|
| 0  | ball   | the ball, including blurred mid-flight |
| 1  | rim    | the ring opening (not the backboard) |
| 2  | person | full body, feet included (feet give the shot location) |

Aim for variety: day / night / floodlights, sun glare, different backboards and nets, multiple
balls on adjacent courts. A few thousand labelled frames gets a usable first model; hard cases
(ball against a busy background, ball partly behind the rim) matter most.

### Train and export

```bash
cd ml/solo-detector
pip install ultralytics==8.3.*
python train.py --data dataset.yaml --epochs 150
python check_model.py runs/detect/runback/weights/best_saved_model/best_float16.tflite
```

Copy the `.tflite` to `mobile/assets/models/runback-detector.tflite` and set `BUNDLED` in
`mobile/src/vision/model.ts` to `require('../../assets/models/runback-detector.tflite')`, or host it
and set `EXPO_PUBLIC_DETECTOR_URL`.
