"""
app.py — Flask backend for ATSC
Replaces FastAPI main.py — run with:
  python app.py
  OR
  flask run --port 8000
"""

import base64
from concurrent.futures import ThreadPoolExecutor
import os
import threading
import time

import cv2
import numpy as np
from dotenv import load_dotenv
load_dotenv()

from flask import Flask, request, jsonify
from flask_cors import CORS

from atsc_cv.detector import VehicleDetector
from atsc_cv.lane_analyzer import LaneAnalyzer
from atsc_cv.state_builder import build_presslight_state
from presslight.agent import PressLightAgent
from presslight.phase_map import DEFAULT_4WAY_CONFIG

app = Flask(__name__)
CORS(app)

# ── Singletons (thread-safe lazy detector + stateless analyzer) ───────────────
_detector = None
_detector_lock = threading.Lock()
_lane_analyzer = LaneAnalyzer()


def get_detector() -> VehicleDetector:
    global _detector
    if _detector is None:
        with _detector_lock:
            if _detector is None:
                _detector = VehicleDetector()
    return _detector


# ── Helpers ───────────────────────────────────────────────────────────────────

def decode_image(b64: str) -> np.ndarray:
    if "," in b64 and b64.lstrip().startswith("data:"):
        b64 = b64.split(",", 1)[1]
    raw = base64.b64decode(b64)
    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode image — unsupported format or corrupted data")
    return img


def analyze_single(lane_id: str, b64: str, roi_polygon=None) -> dict:
    img  = decode_image(b64)
    dets = get_detector().detect(img)
    res  = _lane_analyzer.analyze(img, dets, roi_polygon=roi_polygon)
    return {"lane_id": lane_id, **res}


def _empty_lane_error(lane_id: str, msg: str) -> dict:
    return {
        "lane_id":       lane_id,
        "error":         msg,
        "vehicle_count": 0,
        "queue_length":  0,
        "stopped_count": 0,
        "density":       0.0,
        "confidence":    0.0,
        "class_counts":  {},
        "detections":    [],
    }


def error_response(msg: str, code: int = 400):
    return jsonify({"error": msg}), code


# ── Routes ────────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    det = get_detector()
    labels = {
        "custom":    "atsc_traffic.pt — UA-DETRAC fine-tuned (99.4% mAP)",
        "roboflow":  "Roboflow traffic-ahyux model",
        "yolov8s":   "YOLOv8s generic (COCO pretrained)",
        "heuristic": "OpenCV heuristic (UNRELIABLE)",
    }
    return jsonify({
        "status": "ok",
        "detector": det.mode,
        "detector_label": labels.get(det.mode, det.mode),
    })


@app.post("/analyze")
def analyze():
    """Detect vehicles in a single lane image."""
    data = request.get_json(silent=True)
    if not data:
        return error_response("No JSON body")

    lane_id     = data.get("lane_id", "unknown")
    image_b64   = data.get("image_base64", "")
    roi_polygon = data.get("roi_polygon")

    if not image_b64:
        return error_response("image_base64 is required")

    try:
        result = analyze_single(lane_id, image_b64, roi_polygon)
        return jsonify(result)
    except Exception as e:
        return jsonify(_empty_lane_error(lane_id, str(e)))


@app.post("/signal")
def signal():
    """Run PressLight for given lane counts (no CV)."""
    data = request.get_json(silent=True)
    if not data:
        return error_response("No JSON body")

    config        = data.get("intersection_config") or DEFAULT_4WAY_CONFIG
    lanes         = data.get("lanes", {})
    current_phase = int(data.get("current_phase", 0))
    elapsed_time  = int(data.get("elapsed_time", 0))
    lane_order    = config.get("lane_order", list(lanes.keys()))

    state = build_presslight_state(
        lane_order     = lane_order,
        vehicle_counts = [lanes.get(lid, {}).get("vehicle_count", 0) for lid in lane_order],
        queue_lengths  = [lanes.get(lid, {}).get("queue_length",  0) for lid in lane_order],
        stopped_counts = [
            lanes.get(lid, {}).get("stopped_count", lanes.get(lid, {}).get("vehicle_count", 0))
            for lid in lane_order
        ],
        current_phase  = current_phase,
        elapsed_time   = elapsed_time,
    )

    decision = PressLightAgent(config).choose_action(state)
    return jsonify({
        "intersection_id": data.get("intersection_id", "int_1"),
        "decision": decision,
        "state": state,
    })


def _decode_lane_entry(lane: dict):
    lane_id = lane.get("lane_id", "unknown")
    img_b64 = lane.get("image_base64", "")
    if not img_b64:
        return lane_id, None, lane.get("roi_polygon"), "image_base64 is required"
    try:
        return lane_id, decode_image(img_b64), lane.get("roi_polygon"), None
    except Exception as e:
        return lane_id, None, lane.get("roi_polygon"), str(e)


@app.post("/run")
def run_pipeline():
    """
    Full pipeline: parallel decode + batched CV detection → PressLight decision.
    Main endpoint used by the frontend.
    """
    t0 = time.perf_counter()
    data = request.get_json(silent=True)
    if not data:
        return error_response("No JSON body")

    config        = data.get("intersection_config") or DEFAULT_4WAY_CONFIG
    lanes_input   = data.get("lanes", [])
    current_phase = int(data.get("current_phase", 0))
    elapsed_time  = int(data.get("elapsed_time", 0))
    lane_order    = config.get("lane_order", [l.get("lane_id", f"lane_{i}") for i, l in enumerate(lanes_input)])

    # 1. Decode images concurrently
    if len(lanes_input) > 1:
        with ThreadPoolExecutor(max_workers=min(4, len(lanes_input))) as pool:
            decoded = list(pool.map(_decode_lane_entry, lanes_input))
    else:
        decoded = [_decode_lane_entry(l) for l in lanes_input]

    # 2. Batched CV detection across all valid lane images
    valid_indices = [i for i, (_, img, _, err) in enumerate(decoded) if err is None and img is not None]
    detector = get_detector()
    batch_dets = detector.detect_batch([decoded[i][1] for i in valid_indices]) if valid_indices else []
    dets_by_idx = dict(zip(valid_indices, batch_dets))

    lane_results = []
    for idx, (lane_id, img, roi_polygon, err) in enumerate(decoded):
        if err is not None or img is None:
            lane_results.append(_empty_lane_error(lane_id, err or "Invalid image"))
            continue
        try:
            res = _lane_analyzer.analyze(img, dets_by_idx.get(idx, []), roi_polygon=roi_polygon)
            lane_results.append({"lane_id": lane_id, **res})
        except Exception as e:
            lane_results.append(_empty_lane_error(lane_id, str(e)))

    # 3. Build PressLight state
    result_map     = {r["lane_id"]: r for r in lane_results}
    vehicle_counts = [result_map.get(lid, {}).get("vehicle_count", 0) for lid in lane_order]
    queue_lengths  = [result_map.get(lid, {}).get("queue_length",  0) for lid in lane_order]
    stopped_counts = [result_map.get(lid, {}).get("stopped_count", 0) for lid in lane_order]

    state = build_presslight_state(
        lane_order     = lane_order,
        vehicle_counts = vehicle_counts,
        queue_lengths  = queue_lengths,
        stopped_counts = stopped_counts,
        current_phase  = current_phase,
        elapsed_time   = elapsed_time,
    )

    # 4. Signal decision
    decision = PressLightAgent(config).choose_action(state)
    inference_ms = round((time.perf_counter() - t0) * 1000, 1)

    return jsonify({
        "lane_results":   lane_results,
        "decision":       decision,
        "state":          state,
        "detector_mode":  detector.mode,
        "inference_ms":   inference_ms,
    })


@app.get("/phases/<intersection_config>")
def phases(intersection_config: str):
    return jsonify(DEFAULT_4WAY_CONFIG)


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("\n── ATSC Flask Backend ──")
    get_detector()   # load detector at startup so logs appear before first request
    debug = os.environ.get("FLASK_DEBUG", "false").lower() in ("1", "true", "yes")
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 8000)), debug=debug)
