"""
Training worker: runs YOLOv8 training in a background thread.
"""

import os
import threading
from datetime import datetime
from sqlalchemy.orm import Session

from backend.database import SessionLocal, TrainingJob, STORAGE_DIR
from backend.services.dataset_export import export_to_yolo


def _run_training(job_id: int, project_id: int, epochs: int, batch_size: int, imgsz: int):
    """Runs in a background thread."""
    db: Session = SessionLocal()
    try:
        job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
        if not job:
            return

        job.status = "running"
        job.updated_at = datetime.utcnow()
        db.commit()

        # 1. Export dataset
        try:
            yaml_path = export_to_yolo(project_id, db)
        except ValueError as e:
            job.status = "failed"
            job.error_message = str(e)
            job.updated_at = datetime.utcnow()
            db.commit()
            return

        # 2. Run YOLO training
        try:
            from ultralytics import YOLO
            model = YOLO("yolov8n.pt")  # Use nano model for speed
            results_dir = os.path.join(STORAGE_DIR, "models", str(project_id), f"job_{job_id}")
            os.makedirs(results_dir, exist_ok=True)

            results = model.train(
                data=yaml_path,
                epochs=epochs,
                batch=batch_size,
                imgsz=imgsz,
                project=results_dir,
                name="train",
                exist_ok=True,
                verbose=False,
            )

            # Extract metrics
            try:
                metrics = results.results_dict
                map50 = float(metrics.get("metrics/mAP50(B)", 0.0))
                map50_95 = float(metrics.get("metrics/mAP50-95(B)", 0.0))
            except Exception:
                map50, map50_95 = 0.0, 0.0

            best_model = os.path.join(results_dir, "train", "weights", "best.pt")
            job.status = "completed"
            job.map50 = map50
            job.map50_95 = map50_95
            job.model_path = best_model if os.path.exists(best_model) else None
            job.log_output = f"Training completed. mAP50={map50:.4f}, mAP50-95={map50_95:.4f}"

        except Exception as e:
            job.status = "failed"
            job.error_message = str(e)
            job.log_output = str(e)

    except Exception as exc:
        try:
            job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
            if job:
                job.status = "failed"
                job.error_message = str(exc)
                db.commit()
        except Exception:
            pass
    finally:
        job.updated_at = datetime.utcnow()
        db.commit()
        db.close()


def start_training(job_id: int, project_id: int, epochs: int, batch_size: int, imgsz: int):
    """Spawns background training thread."""
    t = threading.Thread(
        target=_run_training,
        args=(job_id, project_id, epochs, batch_size, imgsz),
        daemon=True,
    )
    t.start()
