import pytest
import numpy as np
from fastapi.testclient import TestClient
from app.main import app, ML_API_KEY
from app.forecasting import (
    aggregate_monthly_spending,
    run_backtest_evaluation,
    predict_spending_forecast,
    BaselineLastValue,
    BaselineMovingAverage,
    BaselineSeasonalNaive,
    LagLinearRegression,
    HoltWintersModel,
    HAS_STATSMODELS,
)

client = TestClient(app)
AUTH_HEADERS = {"X-API-Key": ML_API_KEY}


def sample_16_months():
    return [
        {"month": "2025-07", "expense": 38500.0, "income": 65000.0, "net": 26500.0},
        {"month": "2025-08", "expense": 41200.0, "income": 65000.0, "net": 23800.0},
        {"month": "2025-09", "expense": 39800.0, "income": 70000.0, "net": 30200.0},
        {"month": "2025-10", "expense": 46500.0, "income": 75000.0, "net": 28500.0},
        {"month": "2025-11", "expense": 44200.0, "income": 65000.0, "net": 20800.0},
        {"month": "2025-12", "expense": 42100.0, "income": 65000.0, "net": 22900.0},
        {"month": "2026-01", "expense": 36800.0, "income": 65000.0, "net": 28200.0},
        {"month": "2026-02", "expense": 37200.0, "income": 65000.0, "net": 27800.0},
        {"month": "2026-03", "expense": 39100.0, "income": 80000.0, "net": 40900.0},
        {"month": "2026-04", "expense": 38400.0, "income": 65000.0, "net": 26600.0},
        {"month": "2026-05", "expense": 40100.0, "income": 72000.0, "net": 31900.0},
        {"month": "2026-06", "expense": 39900.0, "income": 65000.0, "net": 25100.0},
        {"month": "2026-07", "expense": 41500.0, "income": 65000.0, "net": 23500.0},
        {"month": "2026-08", "expense": 42300.0, "income": 65000.0, "net": 22700.0},
        {"month": "2026-09", "expense": 43100.0, "income": 75000.0, "net": 31900.0},
        {"month": "2026-10", "expense": 48900.0, "income": 90000.0, "net": 41100.0},
    ]


def test_aggregate_monthly_spending():
    txs = [
        {"amount": 5000, "type": "expense", "date": "2026-01-05"},
        {"amount": 3000, "type": "debt", "date": "2026-01-10"},
        {"amount": 20000, "type": "income", "date": "2026-01-01"},
        {"amount": 4000, "type": "expense", "date": "2026-02-15"},
    ]
    series = aggregate_monthly_spending(transactions=txs)
    assert len(series) == 2
    assert series[0]["month"] == "2026-01"
    assert series[0]["expense"] == 8000.0  # expense + debt
    assert series[0]["income"] == 20000.0
    assert series[1]["month"] == "2026-02"
    assert series[1]["expense"] == 4000.0


def test_baselines_and_lag_regression():
    import numpy as np
    y = np.array([1000.0, 1100.0, 1200.0, 1300.0, 1400.0, 1500.0])

    # Last value
    lv = BaselineLastValue().fit(y)
    p_lv = lv.predict(steps=3)
    assert len(p_lv) == 3
    assert p_lv[0] == 1500.0

    # Moving average
    ma = BaselineMovingAverage(window=3).fit(y)
    p_ma = ma.predict(steps=3)
    assert len(p_ma) == 3
    assert round(p_ma[0], 1) == round((1300 + 1400 + 1500) / 3, 1)

    # Seasonal naive
    sn = BaselineSeasonalNaive().fit(y)
    p_sn = sn.predict(steps=3)
    assert len(p_sn) == 3

    # Lag Linear Regression
    lr = LagLinearRegression(max_lags=2).fit(y)
    p_lr = lr.predict(steps=3)
    assert len(p_lr) == 3
    assert p_lr[0] > 1000.0


def test_holt_winters_model_12_months():
    import numpy as np
    series = sample_16_months()
    y = np.array([x["expense"] for x in series], dtype=float)

    hw = HoltWintersModel().fit(y)
    preds = hw.predict(steps=3)
    assert len(preds) == 3
    assert all(p > 0 for p in preds)


def test_backtest_evaluation():
    series = sample_16_months()
    best_model, metrics, warning = run_backtest_evaluation(series)
    assert best_model in [
        "Last Value Baseline",
        "3-Month Moving Average",
        "Seasonal Naive",
        "Lag Linear Regression",
        "Holt-Winters (Statsmodels)",
    ]
    assert len(metrics) >= 4
    for _, vals in metrics.items():
        assert "mae" in vals
        assert "rmse" in vals
        assert "mape" in vals
        assert vals["mae"] >= 0
        assert vals["rmse"] >= 0
    assert warning is None  # Since 16 months >= 6 months


def test_predict_spending_forecast_full():
    series = sample_16_months()
    result = predict_spending_forecast(monthly_series=series, forecast_horizon=3)
    assert result["success"] is True
    assert result["historical_months_count"] == 16
    assert len(result["predictions"]) == 3
    assert result["is_low_confidence"] is False
    assert result["warning"] is None

    preds = result["predictions"]
    assert preds[0]["month"] == "2026-11"
    assert preds[1]["month"] == "2026-12"
    assert preds[2]["month"] == "2027-01"

    for p in preds:
        assert p["predicted_expense"] > 0
        assert p["lower_bound"] <= p["predicted_expense"]
        assert p["upper_bound"] >= p["predicted_expense"]
        assert p["lower_bound"] >= 0


def test_short_history_low_confidence_warning():
    short_series = [
        {"month": "2026-08", "expense": 30000.0, "income": 50000.0},
        {"month": "2026-09", "expense": 32000.0, "income": 50000.0},
        {"month": "2026-10", "expense": 31000.0, "income": 50000.0},
    ]
    result = predict_spending_forecast(monthly_series=short_series, forecast_horizon=3)
    assert result["success"] is True
    assert result["is_low_confidence"] is True
    assert result["warning"] is not None
    assert "limited" in result["warning"].lower() or "confidence is low" in result["warning"].lower()


def test_forecast_predict_endpoint_unauthorized():
    response = client.post("/forecast/predict", json={"forecast_horizon": 3})
    assert response.status_code == 401


def test_forecast_predict_endpoint_success():
    payload = {
        "monthly_series": sample_16_months(),
        "forecast_horizon": 3,
    }
    response = client.post(
        "/forecast/predict",
        headers=AUTH_HEADERS,
        json=payload,
    )
    assert response.status_code == 200
    data = response.json()
    assert data["success"] is True
    assert data["model_version"] == "forecast-v1.0"
    assert len(data["predictions"]) == 3
    assert "metrics" in data
    assert "candidate_evaluations" in data


def test_holt_winters_available_when_12_or_more_months_data():
    """
    Fails if statsmodels is unavailable or not evaluated when >= 12 months data is provided.
    """
    assert HAS_STATSMODELS is True, "Statsmodels must be installed and importable in ml-service"

    series_12 = sample_16_months()[:12]
    best_model, metrics, warning = run_backtest_evaluation(series_12)
    assert "Holt-Winters (Statsmodels)" in metrics, (
        "Holt-Winters candidate must be evaluated when series length >= 12 months"
    )
    hw_metric = metrics["Holt-Winters (Statsmodels)"]
    assert "mae" in hw_metric and hw_metric["mae"] >= 0
    assert "rmse" in hw_metric and hw_metric["rmse"] >= 0

    # Also directly verify the fitted estimator with 12 months data
    y12 = np.array([x["expense"] for x in series_12], dtype=float)
    hw = HoltWintersModel().fit(y12)
    preds = hw.predict(steps=3)
    assert len(preds) == 3
    assert all(p > 0 for p in preds)


def test_forecasting_logging(caplog):
    """
    Verifies that forecasting.py logs the winning model and Holt-Winters inclusion/skip status.
    """
    import logging

    with caplog.at_level(logging.INFO, logger="finsight.forecasting"):
        run_backtest_evaluation(sample_16_months())
        assert any("Holt-Winters model included" in record.message for record in caplog.records)
        assert any("Winning model:" in record.message for record in caplog.records)

    caplog.clear()
    with caplog.at_level(logging.INFO, logger="finsight.forecasting"):
        short_series = sample_16_months()[:5]
        run_backtest_evaluation(short_series)
        assert any("Holt-Winters model skipped" in record.message for record in caplog.records)

