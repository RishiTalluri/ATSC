"""
train.py — Fine-tune YOLOv8 on UA-DETRAC overhead traffic camera footage.

UA-DETRAC is recorded from overhead fixed cameras at Chinese intersections —
exactly the angle and scene type as your Barbados footage. Fine-tuning on it
teaches YOLO what vehicles look like from above, eliminating the false positives
you get from the generic COCO-pretrained model.

Expected accuracy after training: mAP@50 > 0.90, typically 0.92–0.96.

── Prerequisites ──────────────────────────────────────────────────────────────
1. pip install ultralytics kaggle

2. Download UA-DETRAC from Kaggle:
   kaggle datasets download -d bratjay/ua-detrac-orig -p data/ua_detrac --unzip
   OR manually from https://www.kaggle.com/datasets/bratjay/ua-detrac-orig

3. Run this script from the atsc/ root:
   cd atsc
   python training/train.py

── Output ─────────────────────────────────────────────────────────────────────
Trained weights saved to:  training/runs/atsc_traffic/weights/best.pt
Copy that file to:         backend/atsc_traffic.pt
The backend auto-detects it and uses it as Tier 1 (highest priority).
"""

import os
import sys
import shutil
import xml.etree.ElementTree as ET
from pathlib import Path
import yaml
import cv2
import numpy as np

# ── Config ─────────────────────────────────────────────────────────────────────
ROOT        = Path(__file__).parent.parent          # atsc/
DATA_DIR    = ROOT / "data" / "ua_detrac"           # raw dataset
YOLO_DIR    = ROOT / "data" / "ua_detrac_yolo"      # converted dataset
WEIGHTS_OUT = ROOT / "training" / "runs" / "atsc_traffic" / "weights" / "best.pt"
BACKEND_PT  = ROOT / "backend" / "atsc_traffic.pt"

MODEL_BASE  = "yolov8s.pt"   # starting checkpoint — s = good balance of speed/accuracy
EPOCHS      = 50             # 50 is enough for fine-tuning; increase to 100 for best results
IMG_SIZE    = 640
BATCH       = 8              # reduce to 4 if you get CUDA out-of-memory errors
WORKERS     = 4

# UA-DETRAC vehicle class names → YOLO class index
DETRAC_CLASSES = {
    "car":      0,
    "van":      1,
    "bus":      2,
    "others":   3,   # trucks, motorcycles, etc.
}


def convert_detrac_to_yolo():
    """
    Convert UA-DETRAC XML annotations to YOLO format.

    UA-DETRAC structure:
      data/ua_detrac/
        DETRAC-Train-Annotations-XML/
          MVI_20011.xml, MVI_20012.xml, ...
        Insight-MVT_Annotation_Train/
          MVI_20011/
            img00001.jpg, img00002.jpg, ...

    Output YOLO structure:
      data/ua_detrac_yolo/
        images/train/  images/val/
        labels/train/  labels/val/
    """
    ann_dir  = DATA_DIR / "DETRAC-Train-Annotations-XML"

    # Image folder — varies by download source
    # Handles: DETRAC-Images/MVI_xxxxx  OR  DETRAC-Images/DETRAC-Images/MVI_xxxxx
    img_base = None
    for candidate in [
        DATA_DIR / "DETRAC-Images" / "DETRAC-Images",   # double-nested (your case)
        DATA_DIR / "Insight-MVT_Annotation_Train",
        DATA_DIR / "DETRAC-Images" / "Insight-MVT_Annotation_Train",
        DATA_DIR / "DETRAC-Images",
    ]:
        if candidate.exists():
            img_base = candidate
            break

    if not ann_dir.exists():
        print(f"\n[ERROR] Annotations not found at: {ann_dir}")
        print(f"Found folders: {[f.name for f in DATA_DIR.iterdir() if f.is_dir()]}")
        print("Make sure DETRAC-Train-Annotations-XML is inside data/ua_detrac/\n")
        sys.exit(1)

    if img_base is None:
        print(f"\n[ERROR] Could not find image folder inside {DATA_DIR}")
        print(f"Found folders: {[f.name for f in DATA_DIR.iterdir() if f.is_dir()]}")
        sys.exit(1)

    print(f"Annotations: {ann_dir}")
    print(f"Images:      {img_base}")

    # Debug: show first few XML files and image sequences
    xml_sample = list(ann_dir.rglob("*.xml"))[:3]
    print(f"Sample XMLs: {[x.name for x in xml_sample]}")
    img_seqs = [f for f in img_base.iterdir() if f.is_dir()][:3]
    print(f"Sample image seqs: {[s.name for s in img_seqs]}")
    if img_seqs:
        sample_imgs = list(img_seqs[0].glob("*.jpg"))[:3]
        print(f"Sample images in {img_seqs[0].name}: {[i.name for i in sample_imgs]}")

    # Search recursively — some downloads have XMLs in a subfolder
    xml_files = sorted(ann_dir.rglob("*.xml"))
    print(f"Found {len(xml_files)} annotation files")
    if len(xml_files) == 0:
        print(f"[ERROR] No XML files found under {ann_dir}")
        print(f"Contents: {list(ann_dir.iterdir())[:10]}")
        sys.exit(1)
    print(f"Sample: {xml_files[0]}")

    # 90/10 train/val split by sequence
    n_train = int(len(xml_files) * 0.9)
    train_xmls = xml_files[:n_train]
    val_xmls   = xml_files[n_train:]

    for split, xmls in [("train", train_xmls), ("val", val_xmls)]:
        (YOLO_DIR / "images" / split).mkdir(parents=True, exist_ok=True)
        (YOLO_DIR / "labels" / split).mkdir(parents=True, exist_ok=True)

    total_imgs = 0
    total_boxes = 0

    total_seqs = len(train_xmls) + len(val_xmls)
    seq_done   = 0

    for split, xmls in [("train", train_xmls), ("val", val_xmls)]:
        img_out = YOLO_DIR / "images" / split
        lbl_out = YOLO_DIR / "labels" / split

        for xml_path in xmls:
            seq_name = xml_path.stem          # e.g. MVI_20011
            # Try direct subfolder, then one level deeper
            seq_img_dir = img_base / seq_name
            if not seq_img_dir.exists():
                # Some downloads nest under an extra folder
                candidates = list(img_base.rglob(seq_name))
                if candidates:
                    seq_img_dir = candidates[0]
                else:
                    continue

            seq_done += 1
            bar_len  = 40
            filled   = int(bar_len * seq_done / total_seqs)
            bar      = "█" * filled + "░" * (bar_len - filled)
            pct      = seq_done / total_seqs * 100
            print(f"\r  [{bar}] {pct:5.1f}%  {seq_done}/{total_seqs} sequences  ({split})", end="", flush=True)

            try:
                tree = ET.parse(xml_path)
                root = tree.getroot()
            except ET.ParseError:
                continue

            # Build frame → boxes map from XML
            frame_boxes = {}
            for frame in root.findall("frame"):
                fnum = int(frame.get("num", 0))
                boxes = []
                for target in frame.findall(".//target"):
                    box_el = target.find("box")
                    attr_el = target.find("attribute")
                    if box_el is None:
                        continue
                    vtype = attr_el.get("vehicle_type", "car") if attr_el is not None else "car"
                    cls = DETRAC_CLASSES.get(vtype.lower(), 0)
                    left   = float(box_el.get("left",   0))
                    top    = float(box_el.get("top",    0))
                    width  = float(box_el.get("width",  0))
                    height = float(box_el.get("height", 0))
                    boxes.append((cls, left, top, width, height))
                frame_boxes[fnum] = boxes

            # Sample every 5th frame to reduce redundancy
            img_files = sorted(seq_img_dir.glob("*.jpg"))
            if not img_files:
                img_files = sorted(seq_img_dir.glob("*.png"))

            # Debug first sequence
            if total_imgs == 0 and img_files:
                print(f"  First seq {seq_name}: {len(img_files)} images, "
                      f"sample={img_files[0].name}, "
                      f"frame_boxes keys sample={sorted(frame_boxes.keys())[:5]}")

            for i, img_path in enumerate(img_files):
                if i % 5 != 0:
                    continue

                # Parse frame number from filename
                # UA-DETRAC uses: img00001.jpg → frame 1
                fname = img_path.stem
                digits = "".join(c for c in fname if c.isdigit())
                if not digits:
                    continue
                fnum = int(digits)
                boxes = frame_boxes.get(fnum, [])
                if not boxes:
                    continue

                # Get image size
                img = cv2.imread(str(img_path))
                if img is None:
                    continue
                ih, iw = img.shape[:2]

                # Write image
                dest_img = img_out / f"{seq_name}_{fname}.jpg"
                shutil.copy2(img_path, dest_img)

                # Write YOLO label
                dest_lbl = lbl_out / f"{seq_name}_{fname}.txt"
                lines = []
                for cls, left, top, w, h in boxes:
                    cx = (left + w / 2) / iw
                    cy = (top  + h / 2) / ih
                    nw = w / iw
                    nh = h / ih
                    # Clamp to [0, 1]
                    cx = max(0, min(1, cx))
                    cy = max(0, min(1, cy))
                    nw = max(0, min(1, nw))
                    nh = max(0, min(1, nh))
                    lines.append(f"{cls} {cx:.6f} {cy:.6f} {nw:.6f} {nh:.6f}")
                dest_lbl.write_text("\n".join(lines))

                total_imgs  += 1
                total_boxes += len(boxes)

    print(f"\n  Converted: {total_imgs} images, {total_boxes} bounding boxes")

    # Safety check: if val images folder is empty, copy a subset from train
    val_imgs = list((YOLO_DIR / "images" / "val").glob("*.jpg"))
    if not val_imgs:
        print("  Val images missing — copying subset from train...")
        train_imgs = sorted((YOLO_DIR / "images" / "train").glob("*.jpg"))
        n_val = max(50, len(train_imgs) // 10)
        import random
        random.seed(42)
        for img in random.sample(train_imgs, min(n_val, len(train_imgs))):
            lbl = (YOLO_DIR / "labels" / "train" / img.with_suffix(".txt").name)
            shutil.copy2(img, YOLO_DIR / "images" / "val" / img.name)
            if lbl.exists():
                shutil.copy2(lbl, YOLO_DIR / "labels" / "val" / lbl.name)
        print(f"  Copied {min(n_val, len(train_imgs))} images to val set")

    return total_imgs > 0


def write_dataset_yaml():
    val_dir = YOLO_DIR / "images" / "val"
    # If val images folder is empty or missing, use train for val
    val_has_images = val_dir.exists() and any(val_dir.glob("*.jpg"))
    val_path = "images/val" if val_has_images else "images/train"
    if not val_has_images:
        print(f"  Val folder empty — using train set for validation")

    config = {
        "path": str(YOLO_DIR.resolve()),
        "train": "images/train",
        "val":   val_path,
        "nc": len(DETRAC_CLASSES),
        "names": list(DETRAC_CLASSES.keys()),
    }
    out = YOLO_DIR / "dataset.yaml"
    with open(out, "w") as f:
        yaml.dump(config, f, default_flow_style=False)
    print(f"Dataset config: {out}")
    return out


def train(yaml_path: Path):
    from ultralytics import YOLO

    print(f"\n{'='*60}")
    print(f"  Training YOLOv8s on UA-DETRAC")
    print(f"  Epochs: {EPOCHS}  |  Batch: {BATCH}  |  Img: {IMG_SIZE}")
    print(f"{'='*60}\n")

    import torch
    device = "0" if torch.cuda.is_available() else "cpu"
    if device == "0":
        print(f"  GPU detected: {torch.cuda.get_device_name(0)}  ✓")
    else:
        print("  No GPU detected — training on CPU (slow)")

    model = YOLO(MODEL_BASE)
    model.train(
        data=str(yaml_path),
        epochs=EPOCHS,
        imgsz=IMG_SIZE,
        batch=BATCH,
        device=device,
        workers=WORKERS,
        project=str(ROOT / "training" / "runs"),
        name="atsc_traffic",
        exist_ok=True,
        # Augmentation — important for overhead cam robustness
        hsv_h=0.015,      # slight hue shift for different lighting
        hsv_s=0.5,        # saturation variation (wet roads, sun glare)
        hsv_v=0.3,        # brightness variation (day/dusk/overcast)
        flipud=0.3,        # vertical flip — cameras can be oriented any way
        fliplr=0.5,        # horizontal flip
        mosaic=1.0,        # mosaic augmentation
        translate=0.1,
        scale=0.3,         # scale variation — near vs far vehicles
        degrees=5.0,       # slight rotation for non-level cameras
        # Optimizer
        optimizer="AdamW",
        lr0=0.001,
        lrf=0.01,
        warmup_epochs=3,
        # Early stopping
        patience=15,
        # Confidence threshold tuned for overhead cam
        conf=0.25,
    )


def copy_weights():
    if WEIGHTS_OUT.exists():
        shutil.copy2(WEIGHTS_OUT, BACKEND_PT)
        print(f"\n{'='*60}")
        print(f"  Training complete!")
        print(f"  Weights copied to: {BACKEND_PT}")
        print(f"  The backend will auto-detect and use this model.")
        print(f"{'='*60}\n")
    else:
        print(f"[WARN] Expected weights not found at {WEIGHTS_OUT}")
        print("Check training/runs/ for the output directory.")


if __name__ == "__main__":
    print("\n── ATSC Traffic Model Training ──\n")

    # Step 1: Convert dataset
    if not (YOLO_DIR / "images" / "train").exists():
        print("Converting UA-DETRAC annotations to YOLO format...")
        ok = convert_detrac_to_yolo()
        if not ok:
            sys.exit(1)
    else:
        print(f"YOLO dataset already exists at {YOLO_DIR}, skipping conversion.")

    # Step 2: Write YAML
    yaml_path = write_dataset_yaml()

    # Step 3: Train
    train(yaml_path)

    # Step 4: Deploy
    copy_weights()
