import pytest
import numpy as np
from fastapi.testclient import TestClient

from app.main import app, ML_API_KEY
from app.risk_classifier import (
    FEATURE_NAMES,
    CLASS_NAMES,
    generate_synthetic_risk_data,
    extract_risk_vector,
    predict_risk,
)
from app.model_loader import get_risk_model, get_risk_scaler, get_risk_metadata

client = TestClient(app)
AUTH_HEADERS = {"X-API-Key": ML_API_KEY}


# ============================================================================
# 1. Training Reproducibility Tests (Fixed Seed)
# ============================================================================

def test_synthetic_data_generation_reproducibility():
    """Verify that generate_synthetic_risk_data produces identical arrays with same seed."""
    X1, y1, s1 = generate_synthetic_risk_data(n_samples=200, random_state=42)
    X2, y2, s2 = generate_synthetic_risk_data(n_samples=200, random_state=42)

    np.testing.assert_array_equal(X1, X2)
    np.testing.assert_array_equal(y1, y2)
    np.testing.assert_array_equal(s1, s2)
    assert X1.shape == (200, 5)
    assert len(y1) == 200


def test_feature_vector_extraction_and_parity():
    """Verify extract_risk_vector produces a clean 1x5 array and handles percentage inputs."""
    features_decimal = {
        "savings_rate": 0.35,
        "debt_ratio": 0.15,
        "emergency_fund_ratio": 4.5,
        "expense_volatility": 0.12,
        "discretionary_ratio": 0.25,
    }
    vec_dec = extract_risk_vector(features_decimal)
    assert vec_dec.shape == (1, 5)
    assert vec_dec[0][0] == 0.35
    assert vec_dec[0][1] == 0.15

    # Should normalize 35.0% to 0.35
    features_percent = {
        "savings_rate": 35.0,
        "debt_ratio": 0.15,
        "emergency_fund_ratio": 4.5,
        "expense_volatility": 0.12,
        "discretionary_ratio": 25.0,
    }
    vec_pct = extract_risk_vector(features_percent)
    np.testing.assert_almost_equal(vec_dec, vec_pct, decimal=4)


def test_model_artifacts_loaded():
    """Verify risk model, scaler, and metadata are loaded from disk."""
    model = get_risk_model()
    scaler = get_risk_scaler()
    meta = get_risk_metadata()

    assert model is not None
    assert scaler is not None
    assert meta is not None
    assert meta.get("model_version") == "risk-v1.0"
    assert meta.get("feature_names") == FEATURE_NAMES
    assert meta.get("class_names") == CLASS_NAMES


# ============================================================================
# 2. Endpoint Authentication & Validation Tests
# ============================================================================

def test_risk_predict_auth_required():
    payload = {
        "savings_rate": 0.20,
        "debt_ratio": 0.25,
        "emergency_fund_ratio": 3.0,
        "expense_volatility": 0.20,
        "discretionary_ratio": 0.30,
    }
    # Missing API Key -> 401
    res_no_key = client.post("/risk/predict", json=payload)
    assert res_no_key.status_code == 401

    # Invalid API Key -> 401
    res_bad_key = client.post(
        "/risk/predict", json=payload, headers={"X-API-Key": "invalid-token"}
    )
    assert res_bad_key.status_code == 401


def test_risk_predict_input_validation():
    # Negative debt_ratio should trigger 422 Unprocessable Entity
    invalid_payload = {
        "savings_rate": 0.20,
        "debt_ratio": -0.5,
        "emergency_fund_ratio": 3.0,
        "expense_volatility": 0.20,
        "discretionary_ratio": 0.30,
    }
    res = client.post("/risk/predict", json=invalid_payload, headers=AUTH_HEADERS)
    assert res.status_code == 422


# ============================================================================
# 3. Endpoint Schema & Prediction Tier Tests
# ============================================================================

def test_risk_predict_low_risk_profile():
    """Strong saver with high reserves should classify as Low Risk."""
    low_risk_payload = {
        "savings_rate": 0.45,
        "debt_ratio": 0.05,
        "emergency_fund_ratio": 6.5,
        "expense_volatility": 0.08,
        "discretionary_ratio": 0.18,
    }
    res = client.post("/risk/predict", json=low_risk_payload, headers=AUTH_HEADERS)
    assert res.status_code == 200
    data = res.json()

    assert data["success"] is True
    assert data["predicted_class"] == "Low"
    assert data["model_version"] == "risk-v1.0"
    assert "probabilities" in data
    assert sum(data["probabilities"].values()) == pytest.approx(1.0, abs=1e-3)
    assert data["probabilities"]["Low"] > 0.60
    assert len(data["top_contributing_features"]) == 5
    assert len(data["recommendations"]) >= 1


def test_risk_predict_high_risk_profile():
    """Overleveraged deficit spender should classify as High Risk."""
    high_risk_payload = {
        "savings_rate": -0.15,
        "debt_ratio": 0.65,
        "emergency_fund_ratio": 0.2,
        "expense_volatility": 0.45,
        "discretionary_ratio": 0.48,
    }
    res = client.post("/risk/predict", json=high_risk_payload, headers=AUTH_HEADERS)
    assert res.status_code == 200
    data = res.json()

    assert data["success"] is True
    assert data["predicted_class"] == "High"
    assert data["probabilities"]["High"] > 0.60
    assert data["risk_score"] > 60.0


def test_risk_model_info_endpoint():
    """Verify /risk/model-info returns complete diagnostics."""
    res = client.get("/risk/model-info", headers=AUTH_HEADERS)
    assert res.status_code == 200
    data = res.json()

    assert data["success"] is True
    assert data["model_version"] == "risk-v1.0"
    assert "evaluation_metrics" in data
    assert "confusion_matrix" in data["evaluation_metrics"]
    assert "feature_importance_ranking" in data
    assert len(data["feature_importance_ranking"]) == 5
    assert data["evaluation_metrics"]["accuracy"] > 0.80
    assert data["evaluation_metrics"]["roc_auc_ovr"] > 0.90
