"""
Dataset export service: exports annotated images to YOLO format.
"""

import os
import shutil
from sqlalchemy.orm import Session
from backend.database import Image, Annotation, Project, STORAGE_DIR


def export_to_yolo(project_id: int, db: Session) -> str:
    """
    Exports dataset to:
      storage/datasets/<project_id>/
        images/train/
        labels/train/
        data.yaml
    Returns the path to data.yaml.
    """
    project = db.query(Project).filter(Project.id == project_id).first()
    if not project:
        raise ValueError("Project not found")

    class_names = [c.strip() for c in project.class_names.split(",") if c.strip()]
    if not class_names:
        class_names = ["object"]

    dataset_dir = os.path.join(STORAGE_DIR, "datasets", str(project_id))
    # Clean and recreate
    if os.path.exists(dataset_dir):
        shutil.rmtree(dataset_dir)

    train_img_dir = os.path.join(dataset_dir, "images", "train")
    train_lbl_dir = os.path.join(dataset_dir, "labels", "train")
    os.makedirs(train_img_dir, exist_ok=True)
    os.makedirs(train_lbl_dir, exist_ok=True)

    images = db.query(Image).filter(Image.project_id == project_id).all()
    exported = 0
    for img in images:
        anns = db.query(Annotation).filter(Annotation.image_id == img.id).all()
        if not anns:
            continue  # skip unannotated images

        # Copy image
        dest_img = os.path.join(train_img_dir, img.filename)
        if os.path.exists(img.path):
            shutil.copy2(img.path, dest_img)
        else:
            continue

        # Write label file
        label_file = os.path.join(train_lbl_dir, os.path.splitext(img.filename)[0] + ".txt")
        with open(label_file, "w") as lf:
            for ann in anns:
                lf.write(f"{ann.class_id} {ann.x_center:.6f} {ann.y_center:.6f} {ann.width:.6f} {ann.height:.6f}\n")
        exported += 1

    if exported == 0:
        raise ValueError("No annotated images found for training.")

    # Write data.yaml
    yaml_content = (
        f"path: {dataset_dir}\n"
        f"train: images/train\n"
        f"val: images/train\n"
        f"nc: {len(class_names)}\n"
        f"names: {class_names}\n"
    )
    yaml_path = os.path.join(dataset_dir, "data.yaml")
    with open(yaml_path, "w") as yf:
        yf.write(yaml_content)

    return yaml_path
