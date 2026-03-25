"""
Training router - trigger & poll training jobs.
"""

from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db, Project, TrainingJob
from backend.schemas import TrainRequest, TrainingJobOut
from backend.services.training_worker import start_training

router = APIRouter(tags=["training"])


@router.post("/api/projects/{project_id}/train", response_model=TrainingJobOut, status_code=201)
def start_training_job(project_id: int, payload: TrainRequest, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    # Check if a job is already running
    running = (
        db.query(TrainingJob)
        .filter(TrainingJob.project_id == project_id, TrainingJob.status == "running")
        .first()
    )
    if running:
        raise HTTPException(status_code=409, detail="A training job is already running for this project.")

    job = TrainingJob(
        project_id=project_id,
        status="pending",
        epochs=payload.epochs,
        batch_size=payload.batch_size,
        imgsz=payload.imgsz,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    start_training(job.id, project_id, payload.epochs, payload.batch_size, payload.imgsz)
    db.refresh(job)
    return job


@router.get("/api/projects/{project_id}/train/jobs", response_model=List[TrainingJobOut])
def list_training_jobs(project_id: int, db: Session = Depends(get_db)):
    return (
        db.query(TrainingJob)
        .filter(TrainingJob.project_id == project_id)
        .order_by(TrainingJob.created_at.desc())
        .all()
    )


@router.get("/api/training/jobs/{job_id}", response_model=TrainingJobOut)
def get_training_job(job_id: int, db: Session = Depends(get_db)):
    job = db.query(TrainingJob).filter(TrainingJob.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job
