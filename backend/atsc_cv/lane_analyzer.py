"""
lane_analyzer.py — ROI-based vehicle count, queue length, density estimation.

Queue length heuristic:
  Sort detected vehicles by distance from stop line (bottom of ROI).
  Vehicles whose gap to the next vehicle exceeds threshold break the queue.
  Queue length = number of consecutive vehicles from the stop line.
"""

from collections import Counter
import numpy as np
from typing import Optional


class LaneAnalyzer:
    QUEUE_GAP_PX = 40

    def analyze(self, img: np.ndarray, detections: list, roi_polygon: Optional[list] = None) -> dict:
        h, w = img.shape[:2]

        if roi_polygon:
            in_roi = [d for d in detections if self._center_in_polygon(d.center, roi_polygon, w, h)]
        else:
            in_roi = list(detections)

        vehicle_count = len(in_roi)

        if vehicle_count == 0:
            return {
                "vehicle_count": 0,
                "queue_length":  0,
                "stopped_count": 0,
                "density":       0.0,
                "confidence":    1.0,
                "class_counts":  {},
                "detections":    [],
            }

        sorted_det = sorted(in_roi, key=lambda d: d.bbox[3], reverse=True)

        queue_length = 1
        for i in range(1, len(sorted_det)):
            gap = sorted_det[i - 1].bbox[1] - sorted_det[i].bbox[3]
            if gap <= self.QUEUE_GAP_PX:
                queue_length += 1
            else:
                break

        roi_area = self._polygon_area(roi_polygon, w, h) if roi_polygon else h * w
        occupied = sum(d.area for d in in_roi)
        density  = min(1.0, occupied / max(roi_area, 1))

        stop_zone_y = h * 0.6
        stopped     = sum(1 for d in in_roi if d.center[1] >= stop_zone_y)
        avg_conf    = float(np.mean([d.confidence for d in in_roi]))

        class_counts = dict(Counter(d.class_name for d in in_roi))
        norm_detections = [
            {
                "bbox": [
                    round(max(0.0, min(1.0, d.bbox[0] / max(w, 1))), 4),
                    round(max(0.0, min(1.0, d.bbox[1] / max(h, 1))), 4),
                    round(max(0.0, min(1.0, d.bbox[2] / max(w, 1))), 4),
                    round(max(0.0, min(1.0, d.bbox[3] / max(h, 1))), 4),
                ],
                "class":      d.class_name,
                "confidence": round(float(d.confidence), 3),
            }
            for d in in_roi
        ]

        return {
            "vehicle_count": vehicle_count,
            "queue_length":  queue_length,
            "stopped_count": stopped,
            "density":       round(density, 4),
            "confidence":    round(avg_conf, 3),
            "class_counts":  class_counts,
            "detections":    norm_detections,
        }

    @staticmethod
    def _center_in_polygon(center, polygon, w, h) -> bool:
        cx, cy = center[0] / w, center[1] / h
        n, inside, j = len(polygon), False, len(polygon) - 1
        for i in range(n):
            xi, yi = polygon[i]; xj, yj = polygon[j]
            if ((yi > cy) != (yj > cy)) and (cx < (xj - xi) * (cy - yi) / (yj - yi + 1e-9) + xi):
                inside = not inside
            j = i
        return inside

    @staticmethod
    def _polygon_area(polygon, w, h) -> float:
        pts  = [(p[0] * w, p[1] * h) for p in polygon]
        n    = len(pts)
        area = 0.0
        for i in range(n):
            j = (i + 1) % n
            area += pts[i][0] * pts[j][1] - pts[j][0] * pts[i][1]
        return abs(area) / 2.0
