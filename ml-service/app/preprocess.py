from typing import Dict, Any, List, Union
import numpy as np

# Canonical feature ordering used across training and inference
FEATURE_NAMES: List[str] = [
    "monthly_income",
    "monthly_expense",
    "savings_rate",
    "expense_ratio",
    "discretionary_ratio",
]


def extract_feature_vector(features: Union[Dict[str, Any], Any]) -> np.ndarray:
    """
    Extracts a normalized 2D numpy array [1, 5] matching FEATURE_NAMES order.
    Accepts Pydantic model (SpendingFeatures), dict, or object with attributes.
    """
    if hasattr(features, "model_dump"):
        f_dict = features.model_dump()
    elif isinstance(features, dict):
        f_dict = features
    else:
        f_dict = {
            name: getattr(features, name, 0.0) for name in FEATURE_NAMES
        }

    vector = [
        float(f_dict.get("monthly_income", 0.0)),
        float(f_dict.get("monthly_expense", 0.0)),
        float(f_dict.get("savings_rate", 0.0)),
        float(f_dict.get("expense_ratio", 0.0)),
        float(f_dict.get("discretionary_ratio", 0.3)),
    ]

    return np.array([vector], dtype=np.float64)


def transform_features(features: Union[Dict[str, Any], Any], scaler: Any) -> np.ndarray:
    """
    Applies StandardScaler transformation to the extracted feature vector.
    Ensures strict parity with training-time preprocessing.
    """
    raw_vector = extract_feature_vector(features)
    if scaler is None:
        raise ValueError("Scaler is not initialized")
    return scaler.transform(raw_vector)
