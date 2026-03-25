"""
Main FastAPI application entry point.
"""

import os
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse

from backend.database import create_tables
from backend.routers import projects, images, annotations, training, inference

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FRONTEND_DIR = os.path.join(BASE_DIR, "frontend")

app = FastAPI(
    title="CV Platform API",
    description="A Roboflow-like computer vision platform built with Python",
    version="1.0.0",
)

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Create DB tables on startup
@app.on_event("startup")
def startup():
    create_tables()

# API Routers
app.include_router(projects.router)
app.include_router(images.router)
app.include_router(annotations.router)
app.include_router(training.router)
app.include_router(inference.router)

# Serve frontend static files
if os.path.exists(FRONTEND_DIR):
    app.mount("/static", StaticFiles(directory=os.path.join(FRONTEND_DIR, "css"), html=False), name="css")
    app.mount("/js", StaticFiles(directory=os.path.join(FRONTEND_DIR, "js"), html=False), name="js")

    @app.get("/")
    def serve_index():
        return FileResponse(os.path.join(FRONTEND_DIR, "index.html"))

    @app.get("/project")
    def serve_project():
        return FileResponse(os.path.join(FRONTEND_DIR, "project.html"))

    @app.get("/annotate")
    def serve_annotate():
        return FileResponse(os.path.join(FRONTEND_DIR, "annotate.html"))

    @app.get("/train")
    def serve_train():
        return FileResponse(os.path.join(FRONTEND_DIR, "train.html"))

    @app.get("/infer")
    def serve_infer():
        return FileResponse(os.path.join(FRONTEND_DIR, "infer.html"))
