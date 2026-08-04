"""
MEDA Virtual Pressure Sensor -- FastAPI service.

Serves a trained Random Forest regression pipeline that reconstructs Martian
atmospheric PRESSURE (Pascals) from other MEDA sensor readings recorded by the
Mars 2020 Perseverance rover.

Endpoints
---------
GET  /health              model metadata + feature count + scores
POST /predict             single reading -> predicted pressure
POST /predict-batch       CSV / Parquet upload -> predictions + summary stats
POST /predict-batch/csv   CSV / Parquet upload -> downloadable predictions CSV
"""

from __future__ import annotations

import io
import os
import time
from pathlib import Path
from typing import Optional

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field

import features as F

# --------------------------------------------------------------------------- #
# Configuration
# --------------------------------------------------------------------------- #
MODEL_PATH = Path(__file__).parent / "models" / "meda_rf_app.joblib"
MAX_ROWS = 200_000
REQUIRED_COLUMNS = ["LMST", "LTST", "SOLAR_ZENITHAL_ANGLE", "SOLAR_LONGITUDE_ANGLE"]
# CORS origins for the Vite dev server. Defaults to localhost:5173; override
# with a comma-separated CORS_ORIGINS environment variable if the frontend runs
# on a different host/port.
ALLOWED_ORIGINS = [
    o.strip()
    for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if o.strip()
]

# --------------------------------------------------------------------------- #
# Load the model ONCE at startup (never per request)
# --------------------------------------------------------------------------- #
_bundle = joblib.load(MODEL_PATH)
PIPELINE = _bundle["pipeline"]
FEATURES: list[str] = list(_bundle["features"])
CLIP_BOUNDS: dict = _bundle["clip_bounds"]
TARGET: str = _bundle.get("target", "PRESSURE")
VALID_MSE: float = float(_bundle.get("valid_mse"))
PUBLIC_LB: float = float(_bundle.get("public_lb"))
TRAIN_SOL_RANGE = _bundle.get("train_sol_range")

# Silence the RandomForest's per-tree verbosity at inference time.
try:
    PIPELINE.set_params(rf__verbose=0)
except Exception:
    pass

app = FastAPI(
    title="MEDA Virtual Pressure Sensor",
    description="Reconstructs Martian atmospheric pressure from MEDA sensor readings.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------- #
# Pydantic schema for a single reading
# --------------------------------------------------------------------------- #
class Reading(BaseModel):
    """A single MEDA reading. Required fields must be supplied; optional ones
    default to None and are imputed by the model where absent."""

    # Required
    LMST: str = Field(..., description='Local Mean Solar Time, e.g. "00001M16:05:31.315"')
    LTST: str = Field(..., description='Local True Solar Time, e.g. "0001 15:28:01"')
    SOLAR_ZENITHAL_ANGLE: float = Field(..., description="Solar zenith angle (degrees)")
    SOLAR_LONGITUDE_ANGLE: float = Field(..., description="Solar longitude / Ls (degrees)")

    # Optional
    SCLK: Optional[float] = None
    HUMIDITY_LOCAL_TEMP: Optional[float] = None
    LOCAL_RELATIVE_HUMIDITY: Optional[float] = None
    VOLUME_MIXING_RATIO: Optional[float] = None
    UPWARD_LW_IRRADIANCE: Optional[float] = None
    DOWNWARD_LW_IRRADIANCE: Optional[float] = None

    model_config = {
        "json_schema_extra": {
            "example": {
                "LMST": "00001M16:05:31.315",
                "LTST": "0001 15:28:01",
                "SOLAR_ZENITHAL_ANGLE": 45.2,
                "SOLAR_LONGITUDE_ANGLE": 12.0,
                "HUMIDITY_LOCAL_TEMP": 230.0,
                "LOCAL_RELATIVE_HUMIDITY": 3.1,
                "VOLUME_MIXING_RATIO": 25.0,
                "UPWARD_LW_IRRADIANCE": 180.0,
                "DOWNWARD_LW_IRRADIANCE": 40.0,
            }
        }
    }


class PredictResponse(BaseModel):
    PRESSURE: float
    unit: str = "Pa"


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _predict_frame(df: pd.DataFrame) -> np.ndarray:
    """Run feature engineering + pipeline on a raw input frame."""
    X = F.build_feature_matrix(df, FEATURES, CLIP_BOUNDS)
    preds = PIPELINE.predict(X)
    return np.asarray(preds, dtype=float)


def _read_upload(file: UploadFile, raw: bytes) -> pd.DataFrame:
    """Parse an uploaded CSV or Parquet file into a DataFrame."""
    name = (file.filename or "").lower()
    try:
        if name.endswith(".parquet") or name.endswith(".pq"):
            return pd.read_parquet(io.BytesIO(raw))
        if name.endswith(".csv") or name.endswith(".txt") or name == "":
            return pd.read_csv(io.BytesIO(raw))
        # Fall back to CSV for unknown extensions.
        return pd.read_csv(io.BytesIO(raw))
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(
            status_code=400,
            detail=f"Could not parse '{file.filename}' as CSV or Parquet: {exc}",
        )


def _validate_frame(df: pd.DataFrame) -> None:
    """Enforce row cap and required-column presence; raise HTTP 400 otherwise."""
    if df.empty:
        raise HTTPException(status_code=400, detail="Uploaded file contains no rows.")
    if len(df) > MAX_ROWS:
        raise HTTPException(
            status_code=400,
            detail=f"Too many rows: {len(df):,}. The maximum is {MAX_ROWS:,}.",
        )
    missing = [c for c in REQUIRED_COLUMNS if c not in df.columns]
    if missing:
        raise HTTPException(
            status_code=400,
            detail=(
                "Missing required column(s): "
                + ", ".join(missing)
                + ". Required columns are: "
                + ", ".join(REQUIRED_COLUMNS)
                + "."
            ),
        )


# --------------------------------------------------------------------------- #
# Endpoints
# --------------------------------------------------------------------------- #
@app.get("/health")
def health() -> dict:
    """Model metadata for the frontend's ModelInfo panel."""
    rf = PIPELINE.named_steps.get("rf")
    return {
        "status": "ok",
        "model_type": type(rf).__name__ if rf is not None else "Pipeline",
        "target": TARGET,
        "unit": "Pa",
        "feature_count": len(FEATURES),
        "valid_mse": VALID_MSE,
        "public_lb": PUBLIC_LB,
        "train_sol_range": list(TRAIN_SOL_RANGE) if TRAIN_SOL_RANGE is not None else None,
        "max_rows": MAX_ROWS,
        "required_columns": REQUIRED_COLUMNS,
    }


@app.post("/predict", response_model=PredictResponse)
def predict(reading: Reading) -> PredictResponse:
    """Predict pressure for a single reading."""
    df = pd.DataFrame([reading.model_dump()])
    try:
        pred = _predict_frame(df)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Prediction failed: {exc}")
    return PredictResponse(PRESSURE=float(pred[0]))


@app.post("/predict-batch")
async def predict_batch(file: UploadFile = File(...)) -> dict:
    """Batch prediction returning JSON: predictions + summary statistics."""
    t0 = time.perf_counter()
    raw = await file.read()
    df = _read_upload(file, raw)
    _validate_frame(df)

    try:
        preds = _predict_frame(df)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Prediction failed: {exc}")

    elapsed = time.perf_counter() - t0
    predictions = [
        {"row_id": i, "PRESSURE": float(p)} for i, p in enumerate(preds)
    ]
    summary = {
        "mean": float(np.mean(preds)),
        "std": float(np.std(preds)),
        "min": float(np.min(preds)),
        "max": float(np.max(preds)),
    }
    return {
        "filename": file.filename,
        "row_count": int(len(preds)),
        "unit": "Pa",
        "summary": summary,
        "processing_time_s": round(elapsed, 4),
        "predictions": predictions,
    }


@app.post("/predict-batch/csv")
async def predict_batch_csv(file: UploadFile = File(...)) -> StreamingResponse:
    """Batch prediction returning a downloadable CSV: row_id, PRESSURE."""
    raw = await file.read()
    df = _read_upload(file, raw)
    _validate_frame(df)

    try:
        preds = _predict_frame(df)
    except Exception as exc:  # noqa: BLE001
        raise HTTPException(status_code=400, detail=f"Prediction failed: {exc}")

    out = pd.DataFrame({"row_id": np.arange(len(preds)), "PRESSURE": preds})
    buf = io.StringIO()
    out.to_csv(buf, index=False)
    buf.seek(0)

    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": 'attachment; filename="predictions.csv"'},
    )
