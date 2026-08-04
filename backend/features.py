"""
Feature engineering for the MEDA Virtual Pressure Sensor.

This module must reproduce EXACTLY the feature engineering used at training
time. The trained pipeline (SimpleImputer + RandomForestRegressor) expects the
final columns listed in the joblib bundle under the ``features`` key, in that
precise order.

The two entry points are:

    parse_time(df)   -- derive ``lmst_hour`` and ``ltst_hour`` from the raw
                        LMST / LTST timestamp strings.
    add_features(df) -- add all engineered harmonics / trig / interaction
                        features, apply the training clip bounds, fill any
                        missing model feature with NaN and reindex to the exact
                        feature order the pipeline expects.
"""

from __future__ import annotations

import numpy as np
import pandas as pd

TWO_PI = 2.0 * np.pi


def _to_num(series: pd.Series) -> pd.Series:
    """Coerce a column to float, turning unparseable values into NaN."""
    return pd.to_numeric(series, errors="coerce")


def parse_time(df: pd.DataFrame) -> pd.DataFrame:
    """
    Derive fractional hours from the MEDA time strings.

    LMST format:  "00001M16:05:31.315"
        lmst_hour = slice(6, 8) + slice(9, 11) / 60 + slice(12, 14) / 3600
                  =   "16"      +   "05" / 60      +   "31" / 3600

    LTST format:  "0001 15:28:01"
        ltst_hour = slice(5, 7) + slice(8, 10) / 60 + slice(11, 13) / 3600
                  =   "15"      +   "28" / 60      +   "01" / 3600

    Works on a copy; returns the augmented frame.
    """
    df = df.copy()

    if "LMST" in df.columns:
        s = df["LMST"].astype("string")
        hh = pd.to_numeric(s.str.slice(6, 8), errors="coerce")
        mm = pd.to_numeric(s.str.slice(9, 11), errors="coerce")
        ss = pd.to_numeric(s.str.slice(12, 14), errors="coerce")
        df["lmst_hour"] = hh + mm / 60.0 + ss / 3600.0
    else:
        df["lmst_hour"] = np.nan

    if "LTST" in df.columns:
        s = df["LTST"].astype("string")
        hh = pd.to_numeric(s.str.slice(5, 7), errors="coerce")
        mm = pd.to_numeric(s.str.slice(8, 10), errors="coerce")
        ss = pd.to_numeric(s.str.slice(11, 13), errors="coerce")
        df["ltst_hour"] = hh + mm / 60.0 + ss / 3600.0
    else:
        df["ltst_hour"] = np.nan

    return df


def _add_hour_harmonics(df: pd.DataFrame, col: str) -> None:
    """Add sin/cos harmonics k = 1, 2, 3 of (hour / 24 * 2*pi) in place."""
    angle = df[col] / 24.0 * TWO_PI
    for k in (1, 2, 3):
        df[f"{col}_sin{k}"] = np.sin(k * angle)
        df[f"{col}_cos{k}"] = np.cos(k * angle)


# Model features that are NOT produced by feature engineering here and are not
# part of the accepted input schema. They are intentionally left missing so the
# pipeline's SimpleImputer (constant fill_value = -999) handles them.
def add_features(df: pd.DataFrame, features: list[str], clip_bounds: dict) -> pd.DataFrame:
    """
    Build the full engineered feature matrix.

    Parameters
    ----------
    df : DataFrame
        Frame that has already been through :func:`parse_time` (so it carries
        ``lmst_hour`` and ``ltst_hour``).
    features : list[str]
        Exact ordered feature list from the joblib bundle.
    clip_bounds : dict[str, (lo, hi)]
        Clipping ranges captured from the training data.

    Returns
    -------
    DataFrame
        Columns reindexed to ``features`` order, with any feature not present
        filled with NaN (the pipeline imputes these).
    """
    df = df.copy()

    # Make sure the raw numeric inputs we build on are actually numeric.
    for col in (
        "SOLAR_ZENITHAL_ANGLE",
        "SOLAR_LONGITUDE_ANGLE",
        "HUMIDITY_LOCAL_TEMP",
        "UPWARD_LW_IRRADIANCE",
        "DOWNWARD_LW_IRRADIANCE",
    ):
        if col in df.columns:
            df[col] = _to_num(df[col])

    # --- Time-of-day harmonics -------------------------------------------
    _add_hour_harmonics(df, "ltst_hour")
    _add_hour_harmonics(df, "lmst_hour")

    # --- Solar geometry trig ---------------------------------------------
    if "SOLAR_ZENITHAL_ANGLE" in df.columns:
        sz_rad = np.radians(df["SOLAR_ZENITHAL_ANGLE"])
        df["sz_cos"] = np.cos(sz_rad)
        df["sz_sin"] = np.sin(sz_rad)
    else:
        df["sz_cos"] = np.nan
        df["sz_sin"] = np.nan

    if "SOLAR_LONGITUDE_ANGLE" in df.columns:
        sl_rad = np.radians(df["SOLAR_LONGITUDE_ANGLE"])
        df["sl_sin"] = np.sin(sl_rad)
        df["sl_cos"] = np.cos(sl_rad)
    else:
        df["sl_sin"] = np.nan
        df["sl_cos"] = np.nan

    # --- Interaction / derived features ----------------------------------
    if "HUMIDITY_LOCAL_TEMP" in df.columns:
        df["temp_x_szcos"] = df["HUMIDITY_LOCAL_TEMP"] * df["sz_cos"]
    else:
        df["temp_x_szcos"] = np.nan

    if "UPWARD_LW_IRRADIANCE" in df.columns and "DOWNWARD_LW_IRRADIANCE" in df.columns:
        df["lw_ratio"] = df["UPWARD_LW_IRRADIANCE"] / (df["DOWNWARD_LW_IRRADIANCE"] + 1e-3)
        df["lw_diff"] = df["UPWARD_LW_IRRADIANCE"] - df["DOWNWARD_LW_IRRADIANCE"]
    else:
        df["lw_ratio"] = np.nan
        df["lw_diff"] = np.nan

    # --- Apply training clip bounds --------------------------------------
    for col, (lo, hi) in clip_bounds.items():
        if col in df.columns:
            df[col] = _to_num(df[col]).clip(lo, hi)

    # --- Fill any missing model feature with NaN, then reindex -----------
    for feat in features:
        if feat not in df.columns:
            df[feat] = np.nan

    return df.reindex(columns=features)


def build_feature_matrix(df: pd.DataFrame, features: list[str], clip_bounds: dict) -> pd.DataFrame:
    """Convenience wrapper: parse_time then add_features."""
    return add_features(parse_time(df), features, clip_bounds)
