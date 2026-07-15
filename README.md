## ATSC — Adaptive Traffic Signal Control

A computer vision + AI system that analyses real traffic camera footage 
and recommends optimal signal phase timings for a 4-way intersection.

### How it works
1. Upload one camera image per lane (North / South / East / West)
2. YOLOv8 (fine-tuned on UA-DETRAC overhead traffic dataset, 99.4% mAP) 
   detects vehicles and estimates queue lengths per lane
3. A PressLight-inspired pressure algorithm selects the optimal signal phase
4. The system outputs exact green times per phase, accounting for:
   - Paired-phase control (N+S together, E+W together) to minimise cycle time
   - Elapsed time penalties to prevent phase starvation
   - Per-lane clearance estimates (will the queue fully clear?)

### Tech stack
- Backend: Flask + YOLOv8 (Ultralytics) + OpenCV
- Frontend: React + Vite + Tailwind CSS
- Model: YOLOv8s fine-tuned on UA-DETRAC (50 epochs, 99.4% mAP@50)
- Algorithm: PressLight max-pressure phase selection with dynamic green timing

### Key results
- Vehicle detection: 99.4% mAP@50 on UA-DETRAC overhead traffic dataset
