"""Sanity-check an exported model against what the app expects.

    pip install tensorflow  # or tflite-runtime
    python check_model.py path/to/model.tflite
"""
import sys

import numpy as np

try:
    from tflite_runtime.interpreter import Interpreter
except ImportError:  # pragma: no cover
    from tensorflow.lite.python.interpreter import Interpreter

CLASSES = 3  # ball, rim, person


def main(path: str) -> None:
    it = Interpreter(model_path=path)
    it.allocate_tensors()
    inp = it.get_input_details()[0]
    out = it.get_output_details()[0]
    print("input ", inp["shape"], inp["dtype"])
    print("output", out["shape"], out["dtype"])
    n, h, w, c = inp["shape"]
    assert h == w and c == 3, "app expects a square RGB input"
    assert out["shape"][1] == 4 + CLASSES or out["shape"][2] == 4 + CLASSES, "expected 4 box + 3 class channels"
    x = np.full(inp["shape"], 114 / 255 if inp["dtype"] == np.float32 else 114, dtype=inp["dtype"])
    it.set_tensor(inp["index"], x)
    it.invoke()
    y = it.get_tensor(out["index"])
    print("box value range:", float(y[0, :4].min()), float(y[0, :4].max()), "(<= ~1 means normalised: boxScale 1)")
    print("OK")


if __name__ == "__main__":
    main(sys.argv[1])
