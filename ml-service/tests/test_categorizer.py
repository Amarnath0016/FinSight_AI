import csv
import os
from fastapi.testclient import TestClient

from app.main import app, ML_API_KEY
from app.categorizer import SEED_CSV_PATH

client = TestClient(app)
AUTH_HEADERS = {"X-API-Key": ML_API_KEY}


def test_seed_dataset_exists_and_has_sufficient_samples():
    assert os.path.exists(SEED_CSV_PATH)
    with open(SEED_CSV_PATH, "r", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    assert len(rows) >= 600
    categories = {r["category"] for r in rows}
    assert {"Food", "Groceries", "Transportation", "Utilities", "Cash", "Investments", "Interest", "Loans", "Salary"}.issubset(categories)


def test_categorize_predict_requires_api_key():
    res_missing = client.post("/categorize/predict", json={"text": "SWIGGY ORDER"})
    assert res_missing.status_code == 401

    res_wrong = client.post(
        "/categorize/predict",
        json={"text": "SWIGGY ORDER"},
        headers={"X-API-Key": "wrong-key"},
    )
    assert res_wrong.status_code == 401


def test_categorize_predict_returns_expected_categories_and_confidence():
    cases = [
        ("UPI-SWIGGY-swiggy@ybl-2810554412-UPI", "Food"),
        ("POS 4012XXXXXX1234 BIGBASKET BANGALORE", "Groceries"),
        ("ACH D- HDFC HOME LOAN EMI-0012345", "Loans"),
        ("ATM WDL-HDFC BANK ATM KANPUR", "Cash"),
        ("BILLPAY BSES RAJDHANI ELECTRICITY", "Utilities"),
    ]
    for narration, expected_cat in cases:
        res = client.post(
            "/categorize/predict",
            json={"narration": narration},
            headers=AUTH_HEADERS,
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["category"] == expected_cat
        assert data["confidence"] >= 0.60


def test_categorize_predict_low_confidence_returns_uncategorized():
    for text in ["XYZQQQ 999888", "RANDOM UNKNOWN TRANSFER 123456", ""]:
        res = client.post(
            "/categorize/predict",
            json={"text": text},
            headers=AUTH_HEADERS,
        )
        assert res.status_code == 200
        data = res.json()
        assert data["success"] is True
        assert data["category"] == "Uncategorized"
        assert data["confidence"] < 0.60


def test_categorize_predict_batch_items():
    res = client.post(
        "/categorize/predict",
        json={
            "items": [
                {"narration": "UPI-ZOMATO-zomato@hdfcbank-UPI"},
                {"narration": "XYZQQQ 111222"},
            ]
        },
        headers=AUTH_HEADERS,
    )
    assert res.status_code == 200
    data = res.json()
    assert len(data["predictions"]) == 2
    assert data["predictions"][0]["category"] == "Food"
    assert data["predictions"][0]["confidence"] >= 0.60
    assert data["predictions"][1]["category"] == "Uncategorized"
