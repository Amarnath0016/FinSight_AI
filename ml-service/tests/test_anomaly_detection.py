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


# ============================================================================
# 6. Regression Tests Using Purpose-Built Sample CSV Suite
# ============================================================================

def _load_expense_debt_csv(filename: str):
    import csv
    from pathlib import Path

    csv_path = Path(__file__).resolve().parents[2] / "sample-data" / "test-suite" / filename
    txs = []
    with open(csv_path, newline="", encoding="utf-8") as f:
        for idx, row in enumerate(csv.DictReader(f), start=2):
            tx_type = (row.get("type") or "expense").strip().lower()
            if tx_type in ("emi", "loan", "repayment", "debt"):
                tx_type = "debt"
            if tx_type == "income":
                continue
            txs.append({
                "id": f"row_{idx}",
                "amount": float(row["amount"]),
                "category": row["category"],
                "date": row["date"],
                "merchant": row["merchant"],
                "title": row["title"],
                "type": tx_type,
            })
    return txs


def test_clean_baseline_csv_has_zero_anomalies_and_no_rent_false_positive():
    txs = _load_expense_debt_csv("01_clean_baseline.csv")
    result = run_anomaly_detection(txs)
    assert result["method"] == "IsolationForest"
    assert result["anomalies_detected"] == 0
    assert result["flagged_transactions"] == []
    assert all(
        not item["is_anomaly"]
        for item in result["all_transactions"]
        if "rent" in item["title"].lower()
    )


def test_anomalies_spikes_csv_detects_exact_three_planted_spikes():
    txs = _load_expense_debt_csv("04_anomalies_spikes.csv")
    result = run_anomaly_detection(txs)
    assert result["method"] == "IsolationForest"
    assert result["anomalies_detected"] == 3

    flagged_titles = {item["title"]: item["amount"] for item in result["flagged_transactions"]}
    assert flagged_titles == {
        "Emergency Gadget Purchase": 68000.0,
        "Unknown Online Transfer": 45000.0,
        "Late Night Dining Party": 32000.0,
    }


def test_small_dataset_under30_csv_uses_zscore_iqr_and_flags_catering():
    txs = _load_expense_debt_csv("09_small_dataset_under30.csv")
    result = run_anomaly_detection(txs)
    assert result["method"] == "ZScore/IQR"
    assert result["anomalies_detected"] == 1
    assert result["flagged_transactions"][0]["title"] == "Birthday Party Catering"
    assert result["flagged_transactions"][0]["amount"] == 18000.0


def test_volatile_overspender_csv_respects_statistical_confirmation_gate():
    txs = _load_expense_debt_csv("10_volatile_overspender.csv")
    result = run_anomaly_detection(txs)
    assert result["method"] == "IsolationForest"
    # Under the strict gate (cat_ratio >= 2.0 or z_cat >= 2.5 or rare merchant > 1.5x),
    # all monthly swings in 10_volatile_overspender.csv have cat_ratio <= 1.93 and z_cat <= 1.67
    assert result["anomalies_detected"] == 0


def test_recurring_fixed_amount_obligations_are_never_flagged_even_with_outlier_same_merchant():
    txs = []
    for i in range(30):
        day = (i % 28) + 1
        txs.append({
            "id": f"food_{i}",
            "amount": 350.0 + (i % 4) * 25.0,
            "category": "Food",
            "date": f"2026-03-{day:02d}",
            "merchant": "Swiggy",
            "title": "Lunch",
        })
    # 3 identical monthly rent rows (much higher than Food, single category)
    for m in range(1, 4):
        txs.append({
            "id": f"rent_{m}",
            "amount": 25000.0,
            "category": "Housing",
            "date": f"2026-0{m}-02",
            "merchant": "Landlord",
            "title": "House Rent",
        })
    # Genuine spike at Swiggy should still be flagged
    txs.append({
        "id": "swiggy_spike",
        "amount": 9500.0,
        "category": "Food",
        "date": "2026-03-20",
        "merchant": "Swiggy",
        "title": "Party Order",
    })

    result = run_anomaly_detection(txs)
    flagged_ids = [item["id"] for item in result["flagged_transactions"]]
    assert "swiggy_spike" in flagged_ids
    for m in range(1, 4):
        assert f"rent_{m}" not in flagged_ids


def test_contamination_acts_as_upper_bound_on_non_hard_rule_if_flags():
    # 45 Food transactions with 3 moderate spikes (cat_ratio ~ 2.2-2.3, z_cat < 3.0 hard rule)
    normal_cycle = [200.0, 400.0, 600.0]
    txs = [
        {
            "id": f"n_{i}",
            "amount": normal_cycle[i % 3],
            "category": "Food",
            "date": f"2026-05-{(i % 28) + 1:02d}",
            "merchant": "Swiggy" if i % 2 == 0 else "Zomato",
            "title": "Meal",
        }
        for i in range(42)
    ]
    for j in range(3):
        txs.append({
            "id": f"mod_spike_{j}",
            "amount": 880.0 + j * 20.0,  # ~2.2-2.3x median, z_cat < 3.0
            "category": "Food",
            "date": f"2026-05-{10 + j:02d}",
            "merchant": f"Bistro_{j}",
            "title": "Dinner Out",
        })

    low_cap = run_anomaly_detection(txs, contamination=0.02)
    high_cap = run_anomaly_detection(txs, contamination=0.10)
    assert low_cap["anomalies_detected"] <= 1  # ceil(0.02 * 45) = 1
    assert high_cap["anomalies_detected"] >= low_cap["anomalies_detected"]
    assert high_cap["anomalies_detected"] <= 5  # ceil(0.10 * 45) = 5
