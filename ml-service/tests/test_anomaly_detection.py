import pytest
from fastapi.testclient import TestClient

from app.main import app, ML_API_KEY
from app.anomaly_detection import (
    extract_features_and_stats,
    run_anomaly_detection,
    detect_anomalies_isolation_forest,
    detect_anomalies_zscore_iqr,
)

client = TestClient(app)
AUTH_HEADERS = {"X-API-Key": ML_API_KEY}


# ============================================================================
# 1. Feature Extraction & Helper Unit Tests
# ============================================================================

def test_extract_features_empty_list():
    X, meta = extract_features_and_stats([])
    assert X.shape == (0, 5)
    assert len(meta) == 0


def test_extract_features_shape_and_metadata():
    txs = [
        {"id": "t1", "amount": 500.0, "category": "Food", "date": "2026-03-02", "merchant": "Subway"},
        {"id": "t2", "amount": 600.0, "category": "Food", "date": "2026-03-03", "merchant": "Subway"},
        {"id": "t3", "amount": 400.0, "category": "Food", "date": "2026-03-04", "merchant": "Cafe Coffee Day"},
    ]
    X, meta = extract_features_and_stats(txs)
    assert X.shape == (3, 5)
    assert len(meta) == 3
    # Check day of week (2026-03-02 is Monday = 0)
    assert meta[0]["day_of_week"] == 0
    # Check merchant freq for Subway (2/3 = 0.667)
    assert meta[0]["merchant_freq"] == pytest.approx(0.667, abs=0.01)


# ============================================================================
# 2. Isolation Forest (>30 Transactions) Outlier Injection Tests
# ============================================================================

def test_isolation_forest_flags_injected_outlier():
    # 35 normal food transactions around 300 - 500
    transactions = []
    for i in range(35):
        day = (i % 28) + 1
        transactions.append({
            "id": f"tx_normal_{i}",
            "amount": 350.0 + (i % 5) * 30.0,
            "category": "Food",
            "date": f"2026-03-{day:02d}",
            "merchant": "Swiggy" if i % 2 == 0 else "Zomato",
            "title": "Dinner",
        })

    # Inject massive anomaly: ₹18,000 Food purchase (over 40x typical spend)
    outlier_id = "tx_massive_outlier"
    transactions.append({
        "id": outlier_id,
        "amount": 18000.0,
        "category": "Food",
        "date": "2026-03-15",
        "merchant": "Luxury Palace Banquet",
        "title": "Unusual Banquet Spend",
    })

    result = run_anomaly_detection(transactions)
    assert result["success"] is True
    assert result["method"] == "IsolationForest"
    assert result["total_analyzed"] == 36
    assert result["anomalies_detected"] >= 1

    flagged_ids = [item["id"] for item in result["flagged_transactions"]]
    assert outlier_id in flagged_ids

    outlier_res = next(item for item in result["flagged_transactions"] if item["id"] == outlier_id)
    assert outlier_res["is_anomaly"] is True
    assert outlier_res["anomaly_score"] >= 70.0
    # Human readable reason should mention multiplier or unusual Food spending
    assert "food" in outlier_res["reason"].lower()
    assert ("usual" in outlier_res["reason"].lower() or "unusually" in outlier_res["reason"].lower())


# ============================================================================
# 3. Fallback Z-Score / IQR (<30 Transactions) Outlier Tests
# ============================================================================

def test_zscore_iqr_fallback_flags_outlier_under_30_transactions():
    # 15 transactions total
    transactions = []
    for i in range(14):
        transactions.append({
            "id": f"tx_small_{i}",
            "amount": 200.0 + (i % 4) * 50.0,
            "category": "Groceries",
            "date": f"2026-04-{(i + 1):02d}",
            "merchant": "Blinkit",
            "title": "Daily Groceries",
        })

    # Injected outlier: ₹9,500 Groceries purchase
    outlier_id = "tx_groceries_spike"
    transactions.append({
        "id": outlier_id,
        "amount": 9500.0,
        "category": "Groceries",
        "date": "2026-04-15",
        "merchant": "Bulk Wholesale Club",
        "title": "Massive Bulk Purchase",
    })

    result = run_anomaly_detection(transactions)
    assert result["success"] is True
    assert result["method"] == "ZScore/IQR"
    assert result["total_analyzed"] == 15

    flagged_ids = [item["id"] for item in result["flagged_transactions"]]
    assert outlier_id in flagged_ids

    outlier_res = next(item for item in result["flagged_transactions"] if item["id"] == outlier_id)
    assert outlier_res["is_anomaly"] is True
    assert outlier_res["anomaly_score"] >= 65.0
    assert "groceries" in outlier_res["reason"].lower()


# ============================================================================
# 4. Clean Dataset Without Outliers
# ============================================================================

def test_clean_uniform_dataset_has_low_anomaly_scores():
    transactions = [
        {"id": f"tx_clean_{i}", "amount": 500.0, "category": "Utilities", "date": "2026-05-01", "merchant": "PowerCo"}
        for i in range(20)
    ]
    result = run_anomaly_detection(transactions)
    assert result["success"] is True
    # In uniform identical distribution, no items should cross high anomaly thresholds
    for item in result["all_transactions"]:
        assert item["anomaly_score"] <= 60.0


# ============================================================================
# 5. API Endpoint Tests (POST /anomalies/detect)
# ============================================================================

def test_anomaly_endpoint_requires_auth():
    payload = {
        "transactions": [
            {"amount": 500.0, "category": "Food", "date": "2026-01-01"}
        ]
    }
    # No auth header -> 401
    res = client.post("/anomalies/detect", json=payload)
    assert res.status_code == 401

    # Invalid auth header -> 401
    res_bad = client.post("/anomalies/detect", json=payload, headers={"X-API-Key": "bad-key"})
    assert res_bad.status_code == 401


def test_anomaly_endpoint_detects_outlier_successfully():
    txs = [
        {"id": f"t_{i}", "amount": 300.0 + (i % 3) * 20.0, "category": "Fuel", "date": f"2026-02-{i+1:02d}", "merchant": "Shell"}
        for i in range(32)
    ]
    # Add extreme fuel spike
    txs.append({
        "id": "t_spike",
        "amount": 25000.0,
        "category": "Fuel",
        "date": "2026-02-28",
        "merchant": "Marine Fuel Terminal",
    })

    payload = {"transactions": txs, "contamination": 0.05}
    res = client.post("/anomalies/detect", json=payload, headers=AUTH_HEADERS)
    assert res.status_code == 200

    data = res.json()
    assert data["success"] is True
    assert data["total_analyzed"] == 33
    assert data["anomalies_detected"] >= 1

    flagged_ids = [item["id"] for item in data["flagged_transactions"]]
    assert "t_spike" in flagged_ids

    spike_item = next(item for item in data["flagged_transactions"] if item["id"] == "t_spike")
    assert spike_item["anomaly_score"] >= 70.0
    assert "fuel" in spike_item["reason"].lower()


def test_anomaly_endpoint_handles_empty_transactions():
    payload = {"transactions": []}
    res = client.post("/anomalies/detect", json=payload, headers=AUTH_HEADERS)
    assert res.status_code == 200
    data = res.json()
    assert data["success"] is True
    assert data["total_analyzed"] == 0
    assert data["anomalies_detected"] == 0
    assert len(data["flagged_transactions"]) == 0
