"""Unit tests for ATSC PressLight logic, lane analysis, and Flask API."""

import base64
import sys
import unittest
from pathlib import Path
from unittest.mock import patch

import cv2
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent.parent
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from atsc_cv.detector import Detection
from atsc_cv.lane_analyzer import LaneAnalyzer
from atsc_cv.state_builder import build_presslight_state
from presslight.agent import MIN_GREEN, MAX_GREEN, PressLightAgent
from presslight.phase_map import DEFAULT_4WAY_CONFIG


class TestPressLightAgent(unittest.TestCase):
    def setUp(self):
        self.agent = PressLightAgent(DEFAULT_4WAY_CONFIG)

    def test_selects_higher_queue_phase(self):
        state = build_presslight_state(
            lane_order=DEFAULT_4WAY_CONFIG["lane_order"],
            vehicle_counts=[12, 3, 2, 1],
            queue_lengths=[12, 3, 2, 1],
            stopped_counts=[10, 2, 2, 1],
            current_phase=1,
            elapsed_time=5,
        )
        decision = self.agent.choose_action(state)
        self.assertEqual(decision["recommended_phase"], 0)
        self.assertEqual(decision["timing"]["recommended_green_time"], 30)

    def test_elapsed_penalty_prevents_starvation(self):
        state = build_presslight_state(
            lane_order=DEFAULT_4WAY_CONFIG["lane_order"],
            vehicle_counts=[6, 4, 5, 4],
            queue_lengths=[6, 4, 5, 4],
            stopped_counts=[6, 4, 5, 4],
            current_phase=0,
            elapsed_time=MAX_GREEN,
        )
        decision = self.agent.choose_action(state)
        self.assertTrue(decision["reasoning"]["elapsed_penalty_applied"])
        self.assertEqual(decision["recommended_phase"], 1)

    def test_green_time_clamped_to_bounds(self):
        empty_state = build_presslight_state(
            lane_order=DEFAULT_4WAY_CONFIG["lane_order"],
            vehicle_counts=[0, 0, 0, 0],
            queue_lengths=[0, 0, 0, 0],
            stopped_counts=[0, 0, 0, 0],
            current_phase=0,
            elapsed_time=0,
        )
        self.assertEqual(
            self.agent.choose_action(empty_state)["timing"]["recommended_green_time"],
            MIN_GREEN,
        )

        heavy_state = build_presslight_state(
            lane_order=DEFAULT_4WAY_CONFIG["lane_order"],
            vehicle_counts=[60, 0, 0, 0],
            queue_lengths=[60, 0, 0, 0],
            stopped_counts=[60, 0, 0, 0],
            current_phase=0,
            elapsed_time=0,
        )
        self.assertEqual(
            self.agent.choose_action(heavy_state)["timing"]["recommended_green_time"],
            MAX_GREEN,
        )


class TestLaneAnalyzer(unittest.TestCase):
    def setUp(self):
        self.analyzer = LaneAnalyzer()
        self.img = np.zeros((400, 400, 3), dtype=np.uint8)

    def test_empty_detections(self):
        res = self.analyzer.analyze(self.img, [])
        self.assertEqual(res["vehicle_count"], 0)
        self.assertEqual(res["queue_length"], 0)
        self.assertEqual(res["detections"], [])
        self.assertEqual(res["class_counts"], {})

    def test_queue_breaks_on_large_gap(self):
        dets = [
            Detection([150, 320, 210, 380], 0, 0.95, class_name="car"),
            Detection([150, 250, 210, 305], 0, 0.90, class_name="car"),
            Detection([150, 50, 210, 110], 2, 0.85, class_name="bus"),
        ]
        res = self.analyzer.analyze(self.img, dets)
        self.assertEqual(res["vehicle_count"], 3)
        self.assertEqual(res["queue_length"], 2)
        self.assertEqual(res["class_counts"], {"car": 2, "bus": 1})
        self.assertEqual(len(res["detections"]), 3)


class TestFlaskEndpoints(unittest.TestCase):
    def test_signal_endpoint_uses_stopped_count(self):
        import app as flask_app

        client = flask_app.app.test_client()
        resp = client.post(
            "/signal",
            json={
                "current_phase": 0,
                "elapsed_time": 10,
                "lanes": {
                    "north_in_1": {"vehicle_count": 10, "queue_length": 8, "stopped_count": 6},
                    "south_in_1": {"vehicle_count": 4, "queue_length": 3, "stopped_count": 2},
                    "east_in_1": {"vehicle_count": 2, "queue_length": 2, "stopped_count": 1},
                    "west_in_1": {"vehicle_count": 1, "queue_length": 1, "stopped_count": 1},
                },
            },
        )
        self.assertEqual(resp.status_code, 200)
        data = resp.get_json()
        self.assertEqual(data["state"]["lane_num_vehicle_been_stopped_thres1"], [6, 2, 1, 1])
        self.assertEqual(data["decision"]["recommended_phase"], 0)

    def test_health_endpoint(self):
        import app as flask_app

        class DummyDetector:
            mode = "custom"

        with patch.object(flask_app, "get_detector", return_value=DummyDetector()):
            client = flask_app.app.test_client()
            resp = client.get("/health")
            self.assertEqual(resp.status_code, 200)
            self.assertEqual(resp.get_json()["detector"], "custom")

    def test_run_endpoint_batched_pipeline(self):
        import app as flask_app

        img = np.zeros((200, 200, 3), dtype=np.uint8)
        ok, buf = cv2.imencode(".jpg", img)
        self.assertTrue(ok)
        b64 = base64.b64encode(buf.tobytes()).decode("ascii")

        class DummyBatchDetector:
            mode = "custom"

            def detect_batch(self, imgs):
                return [
                    [Detection([20, 120, 60, 180], 0, 0.92, class_name="car")]
                    if idx == 0
                    else []
                    for idx, _ in enumerate(imgs)
                ]

        with patch.object(flask_app, "get_detector", return_value=DummyBatchDetector()):
            client = flask_app.app.test_client()
            resp = client.post(
                "/run",
                json={
                    "current_phase": 0,
                    "elapsed_time": 0,
                    "lanes": [
                        {"lane_id": "north_in_1", "image_base64": f"data:image/jpeg;base64,{b64}"},
                        {"lane_id": "south_in_1", "image_base64": b64},
                        {"lane_id": "east_in_1",  "image_base64": b64},
                        {"lane_id": "west_in_1",  "image_base64": b64},
                    ],
                },
            )
            self.assertEqual(resp.status_code, 200)
            data = resp.get_json()
            self.assertEqual(data["detector_mode"], "custom")
            self.assertIn("inference_ms", data)
            self.assertEqual(data["lane_results"][0]["vehicle_count"], 1)
            self.assertEqual(data["lane_results"][0]["class_counts"], {"car": 1})
            self.assertEqual(len(data["lane_results"][0]["detections"]), 1)
            self.assertEqual(data["decision"]["recommended_phase"], 0)


if __name__ == "__main__":
    unittest.main()
