"""
Pydantic schemas for request/response validation.
"""

from typing import List, Optional
from datetime import datetime
from pydantic import BaseModel


# --- Project Schemas ---

class ProjectCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    class_names: Optional[str] = ""
    task_type: Optional[str] = "object_detection"


class ProjectUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    class_names: Optional[str] = None


class ProjectOut(BaseModel):
    id: int
    name: str
    description: str
    class_names: str
    task_type: str
    created_at: datetime
    image_count: Optional[int] = 0
    annotation_count: Optional[int] = 0

    class Config:
        from_attributes = True


# --- Image Schemas ---

class ImageOut(BaseModel):
    id: int
    project_id: int
    filename: str
    original_filename: str
    width: int
    height: int
    split: str
    created_at: datetime
    annotation_count: Optional[int] = 0

    class Config:
        from_attributes = True


# --- Annotation Schemas ---

class AnnotationIn(BaseModel):
    class_id: int
    class_name: str
    x_center: float
    y_center: float
    width: float
    height: float


class AnnotationOut(BaseModel):
    id: int
    image_id: int
    class_id: int
    class_name: str
    x_center: float
    y_center: float
    width: float
    height: float

    class Config:
        from_attributes = True


class AnnotationBulk(BaseModel):
    annotations: List[AnnotationIn]


# --- Training Schemas ---

class TrainRequest(BaseModel):
    epochs: Optional[int] = 10
    batch_size: Optional[int] = 16
    imgsz: Optional[int] = 640


class TrainingJobOut(BaseModel):
    id: int
    project_id: int
    status: str
    epochs: int
    batch_size: int
    imgsz: int
    map50: Optional[float] = None
    map50_95: Optional[float] = None
    model_path: Optional[str] = None
    log_output: str
    error_message: Optional[str] = None
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# --- Inference Schemas ---

class Detection(BaseModel):
    class_id: int
    class_name: str
    confidence: float
    x1: float
    y1: float
    x2: float
    y2: float


class InferenceResult(BaseModel):
    detections: List[Detection]
    result_image_url: str
    inference_time_ms: float
