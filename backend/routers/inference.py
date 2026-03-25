"""
Inference router - run YOLOv8 inference on an uploaded image.
"""

import io
import os
import time
import uuid
import shutil

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from backend.database import get_db, Project, TrainingJob, STORAGE_DIR
from backend.schemas import InferenceResult, Detection

router = APIRouter(tags=["inference"])

INFER_RESULTS_DIR = os.path.join(STORAGE_DIR, "inference_results")
os.makedirs(INFER_RESULTS_DIR, exist_ok=True)


@router.post("/api/projects/{project_id}/infer", response_model=InferenceResult)
async def run_inference(
    project_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Find the latest completed training job with a model
    job = (
        db.query(TrainingJob)
        .filter(
            TrainingJob.project_id == project_id,
            TrainingJob.status == "completed",
            TrainingJob.model_path.isnot(None),
        )
        .order_by(TrainingJob.created_at.desc())
        .first()
    )

    if not job or not os.path.exists(job.model_path):
        raise HTTPException(status_code=404, detail="No trained model found for this project. Please train a model first.")

    # Save uploaded file temporarily
    ext = os.path.splitext(file.filename or "")[-1].lower() or ".jpg"
    tmp_path = os.path.join(INFER_RESULTS_DIR, f"tmp_{uuid.uuid4().hex}{ext}")
    with open(tmp_path, "wb") as f:
        shutil.copyfileobj(file.file, f)

    try:
        from ultralytics import YOLO
        from PIL import Image as PILImage, ImageDraw, ImageFont
        import json

        t0 = time.time()
        model = YOLO(job.model_path)
        results = model(tmp_path, verbose=False)
        elapsed_ms = (time.time() - t0) * 1000

        class_names = [c.strip() for c in project.class_names.split(",") if c.strip()]

        detections = []
        if results and len(results) > 0:
            res = results[0]
            boxes = res.boxes
            if boxes is not None:
                for box in boxes:
                    cls_id = int(box.cls[0].item())
                    conf = float(box.conf[0].item())
                    x1, y1, x2, y2 = box.xyxy[0].tolist()
                    cls_name = class_names[cls_id] if cls_id < len(class_names) else str(cls_id)
                    detections.append(Detection(
                        class_id=cls_id,
                        class_name=cls_name,
                        confidence=round(conf, 4),
                        x1=round(x1, 2), y1=round(y1, 2),
                        x2=round(x2, 2), y2=round(y2, 2),
                    ))

        # Draw bounding boxes on image
        pil_img = PILImage.open(tmp_path).convert("RGB")
        draw = ImageDraw.Draw(pil_img)
        colors = ["#7c3aed", "#06b6d4", "#f59e0b", "#ef4444", "#22c55e", "#f97316"]
        for i, det in enumerate(detections):
            color = colors[det.class_id % len(colors)]
            draw.rectangle([det.x1, det.y1, det.x2, det.y2], outline=color, width=3)
            label = f"{det.class_name} {det.confidence:.0%}"
            draw.rectangle([det.x1, det.y1 - 20, det.x1 + len(label) * 7, det.y1], fill=color)
            draw.text((det.x1 + 2, det.y1 - 18), label, fill="white")

        result_filename = f"result_{uuid.uuid4().hex}.jpg"
        result_path = os.path.join(INFER_RESULTS_DIR, result_filename)
        pil_img.save(result_path, "JPEG", quality=92)

        return InferenceResult(
            detections=detections,
            result_image_url=f"/api/inference/results/{result_filename}",
            inference_time_ms=round(elapsed_ms, 2),
        )

    finally:
        if os.path.exists(tmp_path):
            os.remove(tmp_path)


@router.get("/api/inference/results/{filename}")
def serve_inference_result(filename: str):
    path = os.path.join(INFER_RESULTS_DIR, filename)
    if not os.path.exists(path):
        raise HTTPException(status_code=404, detail="Result not found")
    return FileResponse(path)
