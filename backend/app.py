"""
app.py — Flask backend for ATSC
Replaces FastAPI main.py — run with:
  python app.py
  OR
  flask run --port 8000
"""

import base64
import os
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

# ── Detector (loaded once at startup) ─────────────────────────────────────────
_detector = None

def get_detector() -> VehicleDetector:
    global _detector
    if _detector is None:
        _detector = VehicleDetector()
    return _detector


# ── Helpers ───────────────────────────────────────────────────────────────────

def decode_image(b64: str):
    import numpy as np, cv2
    raw = base64.b64decode(b64)
    arr = np.frombuffer(raw, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode image — unsupported format or corrupted data")
    return img


def analyze_single(lane_id: str, b64: str, roi_polygon=None) -> dict:
    img  = decode_image(b64)
    dets = get_detector().detect(img)
    res  = LaneAnalyzer().analyze(img, dets, roi_polygon=roi_polygon)
    return {"lane_id": lane_id, **res}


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
        return jsonify({"lane_id": lane_id, "error": str(e),
                        "vehicle_count": 0, "queue_length": 0,
                        "stopped_count": 0, "confidence": 0.0})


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
        stopped_counts = [lanes.get(lid, {}).get("vehicle_count", 0) for lid in lane_order],
        current_phase  = current_phase,
        elapsed_time   = elapsed_time,
    )

    decision = PressLightAgent(config).choose_action(state)
    return jsonify({
        "intersection_id": data.get("intersection_id", "int_1"),
        "decision": decision,
        "state": state,
    })


@app.post("/run")
def run_pipeline():
    """
    Full pipeline: CV detection per lane → PressLight decision.
    Main endpoint used by the frontend.
    """
    data = request.get_json(silent=True)
    if not data:
        return error_response("No JSON body")

    config        = data.get("intersection_config") or DEFAULT_4WAY_CONFIG
    lanes_input   = data.get("lanes", [])
    current_phase = int(data.get("current_phase", 0))
    elapsed_time  = int(data.get("elapsed_time", 0))
    lane_order    = config.get("lane_order", [l["lane_id"] for l in lanes_input])

    # 1. CV analysis per lane
    lane_results = []
    for lane in lanes_input:
        try:
            res = analyze_single(
                lane["lane_id"],
                lane["image_base64"],
                lane.get("roi_polygon"),
            )
        except Exception as e:
            res = {
                "lane_id": lane["lane_id"], "error": str(e),
                "vehicle_count": 0, "queue_length": 0,
                "stopped_count": 0, "confidence": 0.0,
            }
        lane_results.append(res)

    # 2. Build PressLight state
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

    # 3. Signal decision
    decision = PressLightAgent(config).choose_action(state)

    return jsonify({
        "lane_results":   lane_results,
        "decision":       decision,
        "state":          state,
        "detector_mode":  get_detector().mode,
    })


@app.get("/phases/<intersection_config>")
def phases(intersection_config: str):
    return jsonify(DEFAULT_4WAY_CONFIG)


# ── Entry point ───────────────────────────────────────────────────────────────

if __name__ == "__main__":
    print("\n── ATSC Flask Backend ──")
    get_detector()   # load detector at startup so logs appear before first request
    app.run(host="0.0.0.0", port=8000, debug=True)
