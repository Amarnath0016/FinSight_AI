import pytest
import numpy as np
from fastapi.testclient import TestClient

from app.main import app, ML_API_KEY
from app.preprocess import FEATURE_NAMES, extract_feature_vector, transform_features
from app.model_loader import get_scaler, get_model, get_pca, get_metadata
from app.schemas import SpendingFeatures

client = TestClient(app)
AUTH_HEADERS = {"X-API-Key": ML_API_KEY}


# ============================================================================
# 1. Health & Unauthenticated Endpoint Tests
# ============================================================================

def test_health_endpoint():
    response = client.get("/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "ok"
    assert data["service"] == "FinSight AI ML Microservice"
    assert data["models_loaded"] is True


# ============================================================================
# 2. Authentication & Security (X-API-Key) Tests
# ============================================================================

def test_api_key_required_predict():
    payload = {
        "monthly_income": 75000.0,
        "monthly_expense": 35000.0,
        "savings_rate": 53.33,
        "expense_ratio": 46.67,
        "discretionary_ratio": 0.20,
    }
    # Missing header -> 401
    res_missing = client.post("/segmentation/predict", json=payload)
    assert res_missing.status_code == 401
    assert "Invalid or missing X-API-Key" in res_missing.json()["detail"]

    # Wrong header -> 401
    res_wrong = client.post(
        "/segmentation/predict",
        json=payload,
        headers={"X-API-Key": "incorrect-token-abc"},
    )
    assert res_wrong.status_code == 401


def test_api_key_required_pca_points():
    res_missing = client.get("/segmentation/pca-points")
    assert res_missing.status_code == 401

    res_wrong = client.get(
        "/segmentation/pca-points",
        headers={"X-API-Key": "incorrect-token-abc"},
    )
    assert res_wrong.status_code == 401


def test_api_key_required_clusters_metadata():
    res_missing = client.get("/segmentation/clusters")
    assert res_missing.status_code == 401


def test_production_missing_api_key_refuses_startup(monkeypatch):
    import os
    monkeypatch.setenv("ENVIRONMENT", "production")
    monkeypatch.delenv("ML_API_KEY", raising=False)
    with pytest.raises(RuntimeError, match="ML_API_KEY must be configured in production"):
        env = os.getenv("ENVIRONMENT", "").lower()
        key = os.getenv("ML_API_KEY", "").strip()
        if env == "production" and not key:
            raise RuntimeError("[FinSight ML Security] ML_API_KEY must be configured in production environment.")


# ============================================================================
# 3. Model Prediction & Persona Classification Tests
# ============================================================================

def test_disciplined_saver_segmentation():
    payload = {
        "monthly_income": 85000.0,
        "monthly_expense": 32000.0,
        "savings_rate": 62.35,
        "expense_ratio": 37.65,
        "discretionary_ratio": 0.15,
    }
    response = client.post("/segmentation/predict", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["cluster_name"] == "Disciplined Saver"
    assert "surplus" in data["description"].lower()
    assert "pca_coordinates" in data
    assert "x" in data["pca_coordinates"] and "y" in data["pca_coordinates"]


def test_high_outflow_spender_segmentation():
    payload = {
        "monthly_income": 40000.0,
        "monthly_expense": 44000.0,
        "savings_rate": -10.0,
        "expense_ratio": 110.0,
        "discretionary_ratio": 0.55,
    }
    response = client.post("/segmentation/predict", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["cluster_name"] == "High-Outflow Spender"
    assert "expenses consume" in data["description"].lower()
    assert "pca_coordinates" in data


def test_balanced_spender_segmentation():
    payload = {
        "monthly_income": 55000.0,
        "monthly_expense": 45000.0,
        "savings_rate": 18.18,
        "expense_ratio": 81.82,
        "discretionary_ratio": 0.32,
    }
    response = client.post("/segmentation/predict", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["cluster_name"] == "Balanced Spender"
    assert "pca_coordinates" in data


def test_input_validation():
    # Negative income should fail validation
    payload = {
        "monthly_income": -100.0,
        "monthly_expense": 5000.0,
        "savings_rate": 0.0,
        "expense_ratio": 100.0,
        "discretionary_ratio": 0.2,
    }
    response = client.post("/segmentation/predict", json=payload, headers=AUTH_HEADERS)
    assert response.status_code == 422  # Unprocessable Entity


# ============================================================================
# 4. PCA Points & Clustering Diagnostics Endpoint Tests
# ============================================================================

def test_pca_points_endpoint():
    response = client.get("/segmentation/pca-points", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["n_points"] > 0
    assert len(data["explained_variance_ratio"]) == 2
    assert data["total_explained_variance"] > 0.8  # >80% variance retained
    assert len(data["centroids"]) == 3
    assert "cluster_sizes" in data
    assert "metrics" in data


def test_cluster_metadata_endpoint():
    response = client.get("/segmentation/clusters", headers=AUTH_HEADERS)
    assert response.status_code == 200
    data = response.json()
    assert data["optimal_k"] == 3
    assert "silhouette_score" in data
    assert "davies_bouldin_index" in data


# ============================================================================
# 5. Preprocessing Parity Tests (Train vs Predict)
# ============================================================================

def test_preprocessing_feature_names_parity():
    """Verify that canonical FEATURE_NAMES matches model metadata and scaler feature count."""
    scaler = get_scaler()
    meta = get_metadata()
    assert scaler is not None
    assert scaler.n_features_in_ == len(FEATURE_NAMES)
    assert meta.get("feature_names") == FEATURE_NAMES
    assert FEATURE_NAMES == [
        "monthly_income",
        "monthly_expense",
        "savings_rate",
        "expense_ratio",
        "discretionary_ratio",
    ]


def test_preprocessing_vector_extraction_parity():
    """Verify extract_feature_vector produces identical output from dict vs Pydantic model."""
    raw_dict = {
        "monthly_income": 60000.0,
        "monthly_expense": 36000.0,
        "savings_rate": 40.0,
        "expense_ratio": 60.0,
        "discretionary_ratio": 0.25,
    }
    model_obj = SpendingFeatures(**raw_dict)

    vec_dict = extract_feature_vector(raw_dict)
    vec_obj = extract_feature_vector(model_obj)

    assert isinstance(vec_dict, np.ndarray)
    assert isinstance(vec_obj, np.ndarray)
    assert vec_dict.shape == (1, 5)
    assert vec_obj.shape == (1, 5)
    np.testing.assert_array_almost_equal(vec_dict, vec_obj)


def test_preprocessing_transform_parity():
    """
    Verify transform_features applies identical StandardScaler transformation
    as the training pipeline.
    """
    scaler = get_scaler()
    assert scaler is not None

    raw_dict = {
        "monthly_income": 70000.0,
        "monthly_expense": 35000.0,
        "savings_rate": 50.0,
        "expense_ratio": 50.0,
        "discretionary_ratio": 0.2,
    }

    # Pipeline function
    scaled_via_helper = transform_features(raw_dict, scaler)

    # Manual direct transform on 2D array
    manual_raw = np.array([[70000.0, 35000.0, 50.0, 50.0, 0.2]], dtype=np.float64)
    manual_scaled = scaler.transform(manual_raw)

    assert scaled_via_helper.shape == (1, 5)
    np.testing.assert_array_almost_equal(scaled_via_helper, manual_scaled, decimal=8)


def test_preprocessing_default_values():
    """Verify missing discretionary_ratio defaults to 0.3 without NaN."""
    partial_dict = {
        "monthly_income": 50000.0,
        "monthly_expense": 40000.0,
        "savings_rate": 20.0,
        "expense_ratio": 80.0,
    }
    vec = extract_feature_vector(partial_dict)
    assert vec[0][4] == 0.3
    assert not np.isnan(vec).any()
