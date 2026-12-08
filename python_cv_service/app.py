"""
FastAPI microservice exposing the Python CNN & Computer Vision Video KYC verification endpoints.
Run locally or in Docker/Kubernetes with:
  uvicorn app:app --host 0.0.0.0 --port 8000
"""

from __future__ import annotations

import platform
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

from cnn_models import HAS_TORCH
from cv_pipeline import HAS_OPENCV, run_video_kyc_pipeline


class FrameTensorPayload(BaseModel):
    step_label: str = Field(default="Frame", max_length=64)
    width: int = Field(ge=16, le=128)
    height: int = Field(ge=16, le=128)
    rgb: List[int] = Field(min_length=768)


class VideoKycThresholds(BaseModel):
    face_match_threshold: float = Field(default=0.84, ge=0.5, le=0.99)
    anti_spoof_threshold: float = Field(default=0.62, ge=0.3, le=0.95)
    min_motion_delta: float = Field(default=0.014, ge=0.002, le=0.2)


class VideoKycVerifyRequest(BaseModel):
    application_id: str = Field(min_length=2, max_length=64)
    frames: List[FrameTensorPayload] = Field(min_length=1, max_length=8)
    reference_id_frame: FrameTensorPayload
    thresholds: Optional[VideoKycThresholds] = None


app = FastAPI(
    title="VeriSight Video KYC CNN & Computer Vision Service",
    version="1.0.0",
    description=(
        "Python Computer Vision + CNN service for active liveness, presentation attack "
        "detection (PAD-CNN), and Siamese CNN facial embedding verification."
    ),
)


@app.get("/health")
def health() -> Dict[str, Any]:
    return {
        "status": "ok",
        "service": "verisight-video-kyc-cv",
        "python_version": platform.python_version(),
        "opencv_available": HAS_OPENCV,
        "pytorch_available": HAS_TORCH,
    }


@app.post("/v1/video-kyc/verify")
def verify_video_kyc(req: VideoKycVerifyRequest) -> Dict[str, Any]:
    try:
        return run_video_kyc_pipeline(req.model_dump())
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
