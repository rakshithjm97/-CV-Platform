"""
Annotations router - save/load bounding box annotations per image.
"""

from typing import List
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from backend.database import get_db, Image, Annotation
from backend.schemas import AnnotationBulk, AnnotationOut

router = APIRouter(tags=["annotations"])


@router.get("/api/images/{image_id}/annotations", response_model=List[AnnotationOut])
def get_annotations(image_id: int, db: Session = Depends(get_db)):
    img = db.query(Image).filter(Image.id == image_id).first()
    if not img:
        raise HTTPException(status_code=404, detail="Image not found")
    return db.query(Annotation).filter(Annotation.image_id == image_id).all()


@router.post("/api/images/{image_id}/annotations", response_model=List[AnnotationOut])
def save_annotations(image_id: int, payload: AnnotationBulk, db: Session = Depends(get_db)):
    img = db.query(Image).filter(Image.id == image_id).first()
    if not img:
        raise HTTPException(status_code=404, detail="Image not found")

    # Replace all existing annotations for this image
    db.query(Annotation).filter(Annotation.image_id == image_id).delete()

    created = []
    for ann in payload.annotations:
        db_ann = Annotation(image_id=image_id, **ann.model_dump())
        db.add(db_ann)
        created.append(db_ann)

    db.commit()
    for a in created:
        db.refresh(a)
    return created
