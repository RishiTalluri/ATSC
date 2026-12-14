"""
detector.py — 4-tier vehicle detector

  Tier 1: atsc_traffic.pt  — YOLOv8 fine-tuned on UA-DETRAC (99.4% mAP)
  Tier 2: Roboflow API     — traffic-ahyux model
  Tier 3: YOLOv8s generic  — COCO pretrained
  Tier 4: OpenCV heuristic — unreliable fallback
"""

import os
import numpy as np
from pathlib import Path

VEHICLE_CLASSES = {2: "car", 3: "motorcycle", 5: "bus", 7: "truck"}
DETRAC_CLASSES  = {0: "car", 1: "van", 2: "bus", 3: "others"}
CUSTOM_WEIGHTS  = Path(__file__).parent.parent / "atsc_traffic.pt"


class Detection:
    __slots__ = ("bbox", "class_id", "class_name", "confidence")

    def __init__(self, bbox, class_id, confidence, class_name=None):
        self.bbox       = bbox
        self.class_id   = class_id
        self.class_name = class_name or VEHICLE_CLASSES.get(class_id, "vehicle")
        self.confidence = confidence

    @property
    def area(self):
        x1, y1, x2, y2 = self.bbox
        return max(0, x2 - x1) * max(0, y2 - y1)

    @property
    def center(self):
        x1, y1, x2, y2 = self.bbox
        return ((x1 + x2) / 2, (y1 + y2) / 2)


class VehicleDetector:

    def __init__(self, conf_threshold: float = 0.35):
        self.conf_threshold = conf_threshold
        self.mode           = "heuristic"
        self._yolo          = None
        self._rf_client     = None
        self._rf_model_id   = None
        self._load()

    def _load(self):
        # Tier 1: Custom fine-tuned weights
        if CUSTOM_WEIGHTS.exists():
            try:
                from ultralytics import YOLO
                self._yolo = YOLO(str(CUSTOM_WEIGHTS))
                self.mode  = "custom"
                print("=" * 58)
                print("  [DETECTOR]  atsc_traffic.pt  (UA-DETRAC fine-tuned)")
                print("              99.4% mAP — overhead traffic cam model  ✓")
                print("=" * 58)
                return
            except Exception as e:
                print(f"  [DETECTOR]  Custom weights failed: {e}")

        # Tier 2: Roboflow
        api_key = os.environ.get("ROBOFLOW_API_KEY", "").strip()
        if api_key:
            try:
                from inference_sdk import InferenceHTTPClient
                self._rf_client   = InferenceHTTPClient(api_url="https://serverless.roboflow.com", api_key=api_key)
                self._rf_model_id = self._find_rf_version(api_key)
                self.mode         = "roboflow"
                print("=" * 58)
                print(f"  [DETECTOR]  Roboflow  {self._rf_model_id}  ✓")
                print("=" * 58)
                return
            except Exception as e:
                print(f"  [DETECTOR]  Roboflow failed: {e}")

        # Tier 3: YOLOv8s generic
        try:
            from ultralytics import YOLO
            self._yolo = YOLO("yolov8s.pt")
            self.mode  = "yolov8s"
            print("=" * 58)
            print("  [DETECTOR]  YOLOv8s  (COCO pretrained)")
            print("  NOTE: Not tuned for overhead angles.")
            print("  Copy atsc_traffic.pt to backend/ for best results.")
            print("=" * 58)
            return
        except Exception as e:
            print(f"  [DETECTOR]  YOLOv8s failed: {e}")

        # Tier 4: Heuristic
        print("!" * 58)
        print("  [DETECTOR]  HEURISTIC FALLBACK — UNRELIABLE")
        print("  Copy atsc_traffic.pt to backend/ for real results.")
        print("!" * 58)

    def _find_rf_version(self, api_key):
        import requests
        ws, proj = "school-n3fns", "traffic-ahyux"
        for v in range(1, 6):
            try:
                if requests.head(f"https://serverless.roboflow.com/{ws}/{proj}/{v}?api_key={api_key}", timeout=5).status_code < 400:
                    return f"{ws}/{proj}/{v}"
            except Exception:
                continue
        return f"{ws}/{proj}/1"

    def detect(self, img: np.ndarray) -> list:
        if self.mode in ("custom", "yolov8s"):
            return self._detect_yolo(img)
        if self.mode == "roboflow":
            return self._detect_roboflow(img)
        return self._detect_heuristic(img)

    def detect_batch(self, imgs: list) -> list:
        """Run batched inference when supported, falling back to per-image detection."""
        if not imgs:
            return []
        if self.mode in ("custom", "yolov8s") and len(imgs) > 1:
            try:
                return self._detect_yolo_batch(imgs)
            except Exception:
                pass
        return [self.detect(img) for img in imgs]

    def _yolo_kwargs(self):
        kwargs = dict(verbose=False, conf=self.conf_threshold)
        if self.mode == "yolov8s":
            kwargs["classes"] = list(VEHICLE_CLASSES.keys())
        return kwargs

    def _parse_yolo_result(self, result) -> list:
        names = getattr(result, "names", None) or (
            DETRAC_CLASSES if self.mode == "custom" else VEHICLE_CLASSES
        )
        dets = []
        for box in result.boxes:
            cls_id = int(box.cls[0])
            cls_name = names.get(cls_id, "vehicle") if isinstance(names, dict) else "vehicle"
            dets.append(Detection(box.xyxy[0].tolist(), cls_id, float(box.conf[0]), class_name=cls_name))
        return dets

    def _detect_yolo(self, img):
        results = self._yolo(img, **self._yolo_kwargs())
        dets = []
        for r in results:
            dets.extend(self._parse_yolo_result(r))
        return dets

    def _detect_yolo_batch(self, imgs: list) -> list:
        results = self._yolo(imgs, **self._yolo_kwargs())
        return [self._parse_yolo_result(r) for r in results]

    def _detect_roboflow(self, img):
        import cv2, tempfile, os as _os
        with tempfile.NamedTemporaryFile(suffix=".jpg", delete=False) as f:
            tmp = f.name
        cv2.imwrite(tmp, img)
        try:
            result = self._rf_client.infer(tmp, model_id=self._rf_model_id)
        finally:
            _os.unlink(tmp)
        return [
            Detection([p["x"]-p["width"]/2, p["y"]-p["height"]/2, p["x"]+p["width"]/2, p["y"]+p["height"]/2], 2, p.get("confidence", 0.5))
            for p in (result.get("predictions", []) if isinstance(result, dict) else [])
        ]

    def _detect_heuristic(self, img):
        import cv2
        h, w   = img.shape[:2]
        roi_y  = int(h * 0.12)
        roi    = img[roi_y:, :]
        rh, rw = roi.shape[:2]
        gray   = cv2.cvtColor(roi, cv2.COLOR_BGR2GRAY).astype(float)
        dog    = np.abs(cv2.GaussianBlur(gray,(0,0),2) - cv2.GaussianBlur(gray,(0,0),12))
        norm   = dog / (dog.max() + 1e-6)
        fg     = (norm > np.percentile(norm, 82)).astype(np.uint8) * 255
        mh, mw = int(rh*.06), int(rw*.03)
        fg[:mh,:]=0; fg[rh-mh:,:]=0; fg[:,:mw]=0; fg[:,rw-mw:]=0; fg[:int(rh*.20),:]=0
        closed = cv2.morphologyEx(fg, cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)), iterations=1)
        dist   = cv2.distanceTransform(closed, cv2.DIST_L2, 5)
        _, sure = cv2.threshold(dist, 0.35*dist.max() if dist.max()>0 else 1, 255, 0)
        n_lbl, labels = cv2.connectedComponents(sure.astype(np.uint8))
        dets, boxes, scores = [], [], []
        for lbl in range(1, n_lbl):
            mask = (labels==lbl).astype(np.uint8)
            mf   = cv2.bitwise_and(closed, cv2.dilate(mask*255, np.ones((15,15),np.uint8)))
            cnts,_ = cv2.findContours(mf, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
            if not cnts: continue
            cnt  = max(cnts, key=cv2.contourArea)
            area = cv2.contourArea(cnt)
            if not (350 < area < rh*rw*0.10): continue
            x,y,bw,bh = cv2.boundingRect(cnt)
            if not (0.3 < bw/max(bh,1) < 4.5) or bw>rw*.35 or bh>rh*.45: continue
            conf = min(0.45, 0.25+(area/3000)*0.05)
            dets.append(Detection([x,y+roi_y,x+bw,y+roi_y+bh],2,conf))
            boxes.append([x,y,bw,bh]); scores.append(conf)
        if not dets: return []
        idxs = cv2.dnn.NMSBoxes(boxes, scores, 0.0, 0.3)
        return [dets[i] for i in (idxs.flatten() if len(idxs)>0 else [])]
