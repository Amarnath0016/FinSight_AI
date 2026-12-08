import os
import json
import joblib
from typing import Optional, Dict, Any

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "models")

MODEL_PATH = os.path.join(MODELS_DIR, "kmeans_model.joblib")
SCALER_PATH = os.path.join(MODELS_DIR, "scaler.joblib")
PCA_PATH = os.path.join(MODELS_DIR, "pca_model.joblib")
META_PATH = os.path.join(MODELS_DIR, "metadata.json")

RISK_MODEL_PATH = os.path.join(MODELS_DIR, "risk_model.joblib")
RISK_SCALER_PATH = os.path.join(MODELS_DIR, "risk_scaler.joblib")
RISK_META_PATH = os.path.join(MODELS_DIR, "risk_metadata.json")

CATEGORIZER_MODEL_PATH = os.path.join(MODELS_DIR, "categorizer_model.joblib")
CATEGORIZER_META_PATH = os.path.join(MODELS_DIR, "categorizer_metadata.json")

# In-memory cached artifacts singleton
_cached_model: Optional[Any] = None
_cached_scaler: Optional[Any] = None
_cached_pca: Optional[Any] = None
_cached_metadata: Optional[Dict[str, Any]] = None

_cached_risk_model: Optional[Any] = None
_cached_risk_scaler: Optional[Any] = None
_cached_risk_metadata: Optional[Dict[str, Any]] = None

_cached_categorizer_model: Optional[Any] = None
_cached_categorizer_metadata: Optional[Dict[str, Any]] = None


def load_artifacts(force_reload: bool = False) -> Dict[str, Any]:
    """
    Loads and caches ML artifacts (K-Means, PCA, Risk Classifier, Scalers, metadata).
    Returns a dictionary of loaded artifact references.
    """
    global _cached_model, _cached_scaler, _cached_pca, _cached_metadata
    global _cached_risk_model, _cached_risk_scaler, _cached_risk_metadata
    global _cached_categorizer_model, _cached_categorizer_metadata

    if force_reload or _cached_model is None:
        if os.path.exists(MODEL_PATH):
            _cached_model = joblib.load(MODEL_PATH)
        else:
            _cached_model = None

    if force_reload or _cached_scaler is None:
        if os.path.exists(SCALER_PATH):
            _cached_scaler = joblib.load(SCALER_PATH)
        else:
            _cached_scaler = None

    if force_reload or _cached_pca is None:
        if os.path.exists(PCA_PATH):
            _cached_pca = joblib.load(PCA_PATH)
        else:
            _cached_pca = None

    if force_reload or _cached_metadata is None:
        if os.path.exists(META_PATH):
            with open(META_PATH, "r") as f:
                _cached_metadata = json.load(f)
        else:
            _cached_metadata = None

    # Load Risk Classifier artifacts
    if force_reload or _cached_risk_model is None:
        if os.path.exists(RISK_MODEL_PATH):
            _cached_risk_model = joblib.load(RISK_MODEL_PATH)
        else:
            _cached_risk_model = None

    if force_reload or _cached_risk_scaler is None:
        if os.path.exists(RISK_SCALER_PATH):
            _cached_risk_scaler = joblib.load(RISK_SCALER_PATH)
        else:
            _cached_risk_scaler = None

    if force_reload or _cached_risk_metadata is None:
        if os.path.exists(RISK_META_PATH):
            with open(RISK_META_PATH, "r") as f:
                _cached_risk_metadata = json.load(f)
        else:
            _cached_risk_metadata = None

    # Load Transaction Categorizer artifacts
    if force_reload or _cached_categorizer_model is None:
        if os.path.exists(CATEGORIZER_MODEL_PATH):
            _cached_categorizer_model = joblib.load(CATEGORIZER_MODEL_PATH)
        else:
            _cached_categorizer_model = None

    if force_reload or _cached_categorizer_metadata is None:
        if os.path.exists(CATEGORIZER_META_PATH):
            with open(CATEGORIZER_META_PATH, "r") as f:
                _cached_categorizer_metadata = json.load(f)
        else:
            _cached_categorizer_metadata = None

    return {
        "model": _cached_model,
        "scaler": _cached_scaler,
        "pca": _cached_pca,
        "metadata": _cached_metadata,
        "risk_model": _cached_risk_model,
        "risk_scaler": _cached_risk_scaler,
        "risk_metadata": _cached_risk_metadata,
        "categorizer_model": _cached_categorizer_model,
        "categorizer_metadata": _cached_categorizer_metadata,
        "is_ready": (
            _cached_model is not None
            and _cached_scaler is not None
            and _cached_risk_model is not None
        ),
        "version": (_cached_metadata or {}).get("model_version", "unknown"),
        "risk_version": (_cached_risk_metadata or {}).get("model_version", "unknown"),
        "categorizer_version": (_cached_categorizer_metadata or {}).get("model_version", "unknown"),
    }


def get_model() -> Optional[Any]:
    if _cached_model is None:
        load_artifacts()
    return _cached_model


def get_scaler() -> Optional[Any]:
    if _cached_scaler is None:
        load_artifacts()
    return _cached_scaler


def get_pca() -> Optional[Any]:
    if _cached_pca is None:
        load_artifacts()
    return _cached_pca


def get_metadata() -> Optional[Dict[str, Any]]:
    if _cached_metadata is None:
        load_artifacts()
    return _cached_metadata


def get_risk_model() -> Optional[Any]:
    if _cached_risk_model is None:
        load_artifacts()
    return _cached_risk_model


def get_risk_scaler() -> Optional[Any]:
    if _cached_risk_scaler is None:
        load_artifacts()
    return _cached_risk_scaler


def get_risk_metadata() -> Optional[Dict[str, Any]]:
    if _cached_risk_metadata is None:
        load_artifacts()
    return _cached_risk_metadata


def get_categorizer_model() -> Optional[Any]:
    if _cached_categorizer_model is None:
        load_artifacts()
    return _cached_categorizer_model


def get_categorizer_metadata() -> Optional[Dict[str, Any]]:
    if _cached_categorizer_metadata is None:
        load_artifacts()
    return _cached_categorizer_metadata
