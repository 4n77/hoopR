"""
Train and export the RUNBACK on-device detector (ball / rim / person).

    pip install ultralytics==8.3.*
    python train.py --data dataset.yaml --epochs 150

Produces runs/detect/runback/weights/best_saved_model/best_float16.tflite
(input 320x320x3 float32, output [1, 7, 2100], normalised boxes), which is exactly what
mobile/src/vision/CameraStage.tsx expects. Copy it to
mobile/assets/models/runback-detector.tflite and point BUNDLED in mobile/src/vision/model.ts at it.
"""
import argparse

from ultralytics import YOLO


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--data", default="dataset.yaml")
    ap.add_argument("--model", default="yolo11n.pt", help="small = fast on phones; n or s")
    ap.add_argument("--epochs", type=int, default=150)
    ap.add_argument("--imgsz", type=int, default=320, help="must match the app's model input")
    ap.add_argument("--int8", action="store_true", help="int8 export (needs calibration images)")
    args = ap.parse_args()

    model = YOLO(args.model)
    model.train(
        data=args.data,
        epochs=args.epochs,
        imgsz=args.imgsz,
        name="runback",
        # The ball is small and fast: keep mosaic/scale aug, add motion-ish blur via hsv/translate.
        mosaic=1.0,
        scale=0.6,
        translate=0.15,
        fliplr=0.5,
        close_mosaic=15,
    )
    metrics = model.val()
    print("mAP50-95 per class:", dict(zip(model.names.values(), metrics.box.maps)))
    model.export(format="tflite", imgsz=args.imgsz, int8=args.int8, nms=False)


if __name__ == "__main__":
    main()
