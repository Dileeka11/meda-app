"""
Generate Figure 4.1 -- system architecture diagram for the MEDA Virtual
Pressure Sensor. Reproduces the real pipeline: raw MEDA readings ->
feature engineering (features.py) -> imputer + RandomForest pipeline
(meda_rf_app.joblib) -> FastAPI service (main.py) -> React frontend.

Run:  ./venv/Scripts/python.exe make_architecture_diagram.py
Out:  ../figures/architecture_diagram.png
"""
from __future__ import annotations

from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyArrowPatch, FancyBboxPatch

OUT = Path(__file__).resolve().parents[1] / "figures" / "architecture_diagram.png"
OUT.parent.mkdir(parents=True, exist_ok=True)

# --- palette --------------------------------------------------------------
C_DATA = "#E8531E"   # Mars orange -- data
C_FEAT = "#2E7D64"   # green       -- feature engineering
C_MODEL = "#1F4E79"  # blue        -- model
C_API = "#5B3A8C"    # purple      -- service
C_UI = "#B4791A"     # amber       -- frontend
EDGE = "#222222"

fig, ax = plt.subplots(figsize=(9.5, 11.5))
ax.set_xlim(0, 10)
ax.set_ylim(0, 13.4)
ax.axis("off")


def box(x, y, w, h, title, lines, color):
    """Draw a rounded stage box with a bold title and body lines."""
    ax.add_patch(
        FancyBboxPatch(
            (x, y), w, h,
            boxstyle="round,pad=0.02,rounding_size=0.18",
            linewidth=1.6, edgecolor=EDGE,
            facecolor=color, alpha=0.14, mutation_aspect=1,
        )
    )
    ax.text(x + w / 2, y + h - 0.34, title, ha="center", va="top",
            fontsize=12.5, fontweight="bold", color=color)
    ax.text(x + w / 2, y + h - 0.78, "\n".join(lines), ha="center", va="top",
            fontsize=9.3, color="#333333", linespacing=1.45)


def arrow(x, y0, y1, label=None):
    ax.add_patch(
        FancyArrowPatch(
            (x, y0), (x, y1),
            arrowstyle="-|>", mutation_scale=20,
            linewidth=1.8, color=EDGE,
        )
    )
    if label:
        ax.text(x + 0.15, (y0 + y1) / 2, label, ha="left", va="center",
                fontsize=8.6, style="italic", color="#555555")


cx = 2.9          # left edge of the centred column
w = 4.2           # box width
mid = cx + w / 2  # arrow x

# 1. Data source
box(cx, 11.55, w, 1.55, "MEDA Sensor Readings",
    ["Mars 2020 Perseverance rover",
     "CSV / Parquet: LMST, LTST, solar angles,",
     "humidity, LW irradiance"], C_DATA)

# 2. Feature engineering
box(cx, 9.15, w, 1.9, "Feature Engineering  (features.py)",
    ["parse_time -> lmst_hour / ltst_hour",
     "time-of-day harmonics sin/cos (k=1,2,3)",
     "solar-geometry trig + interactions",
     "training clip bounds -> 35 features"], C_FEAT)

# 3. Model pipeline
box(cx, 6.7, w, 1.95, "Model Pipeline  (meda_rf_app.joblib)",
    ["SimpleImputer (fill = -999)",
     "        ↓",
     "RandomForestRegressor",
     "-> PRESSURE (Pa)"], C_MODEL)

# 4. FastAPI service
box(cx, 4.15, w, 2.0, "FastAPI Service  (main.py)",
    ["GET  /health   -> model metadata",
     "POST /predict  -> single reading",
     "POST /predict-batch -> JSON + stats",
     "POST /predict-batch/csv -> CSV"], C_API)

# 5. Frontend
box(cx, 1.7, w, 1.7, "React + Vite Frontend",
    ["single-reading form  |  batch CSV upload",
     "ModelInfo panel (valid_mse, features,",
     "train sol range)"], C_UI)

# arrows between stages
arrow(mid, 11.5, 11.1, "raw readings")
arrow(mid, 9.1, 8.7, "35-feature matrix")
arrow(mid, 6.65, 6.2, "predicted pressure")
# bidirectional between API and UI (HTTP / JSON)
ax.add_patch(FancyArrowPatch((mid, 4.1), (mid, 3.45), arrowstyle="<|-|>",
             mutation_scale=20, linewidth=1.8, color=EDGE))
ax.text(mid + 0.15, 3.78, "HTTP / JSON", ha="left", va="center",
        fontsize=8.6, style="italic", color="#555555")

# title + caption
ax.text(5, 13.1, "MEDA Virtual Pressure Sensor — System Architecture",
        ha="center", va="center", fontsize=14.5, fontweight="bold",
        color="#111111")
ax.text(5, 0.9, "Figure 4.1  End-to-end pipeline: MEDA readings are engineered into "
        "35 features, scored by an imputer + Random Forest\npipeline, served over "
        "FastAPI, and consumed by the React frontend.",
        ha="center", va="center", fontsize=8.6, color="#555555")

fig.savefig(OUT, dpi=200, bbox_inches="tight", facecolor="white")
print("saved:", OUT)
