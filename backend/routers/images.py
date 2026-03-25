"""
Images router - upload, list, delete images within a project.
"""

import os
import uuid
import shutil
from typing import List

from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from fastapi.responses import FileResponse
from sqlalchemy import func
from sqlalchemy.orm import Session
from PIL import Image as PILImage

from backend.database import get_db, Project, Image, Annotation, STORAGE_DIR
from backend.schemas import ImageOut

router = APIRouter(tags=["images"])

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".bmp", ".webp"}


def _project_upload_dir(project_id: int) -> str:
    path = os.path.join(STORAGE_DIR, "projects", str(project_id), "images")
    os.makedirs(path, exist_ok=True)
    return path


def _enrich_image(img: Image, db: Session) -> ImageOut:
    ann_count = db.query(func.count(Annotation.id)).filter(Annotation.image_id == img.id).scalar()
    out = ImageOut.model_validate(img)
    out.annotation_count = ann_count
    return out


# ---- Upload images ----
@router.post("/api/projects/{project_id}/images", response_model=List[ImageOut], status_code=201)
async def upload_images(
    project_id: int,
    files: List[UploadFile] = File(...),
    db: Session = Depends(get_db),
):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")

    upload_dir = _project_upload_dir(project_id)
    created = []

    for upload in files:
        ext = os.path.splitext(upload.filename or "")[-1].lower()
        if ext not in ALLOWED_EXTENSIONS:
            continue

        unique_name = f"{uuid.uuid4().hex}{ext}"
        dest_path = os.path.join(upload_dir, unique_name)

        with open(dest_path, "wb") as f:
            shutil.copyfileobj(upload.file, f)

        # Get dimensions
        try:
            with PILImage.open(dest_path) as pil_img:
                w, h = pil_img.size
        except Exception:
            w, h = 0, 0

        db_image = Image(
            project_id=project_id,
            filename=unique_name,
            original_filename=upload.filename or unique_name,
            path=dest_path,
            width=w,
            height=h,
        )
        db.add(db_image)
        db.flush()
        created.append(db_image)

    db.commit()
    for img in created:
        db.refresh(img)

    return [_enrich_image(img, db) for img in created]


# ---- List images ----
@router.get("/api/projects/{project_id}/images", response_model=List[ImageOut])
def list_images(project_id: int, db: Session = Depends(get_db)):
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise HTTPException(status_code=404, detail="Project not found")
    images = db.query(Image).filter(Image.project_id == project_id).order_by(Image.created_at.desc()).all()
    return [_enrich_image(img, db) for img in images]


# ---- Serve image file ----
@router.get("/api/images/{image_id}/file")
def serve_image(image_id: int, db: Session = Depends(get_db)):
    img = db.query(Image).filter(Image.id == image_id).first()
    if not img or not os.path.exists(img.path):
        raise HTTPException(status_code=404, detail="Image not found")
    return FileResponse(img.path)


# ---- Delete image ----
@router.delete("/api/images/{image_id}", status_code=204)
def delete_image(image_id: int, db: Session = Depends(get_db)):
    img = db.query(Image).filter(Image.id == image_id).first()
    if not img:
        raise HTTPException(status_code=404, detail="Image not found")
    if os.path.exists(img.path):
        os.remove(img.path)
    db.delete(img)
    db.commit()
