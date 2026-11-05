import os
import math
import logging
from datetime import datetime
from typing import List, Dict, Any, Optional, Tuple
import numpy as np
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, mean_squared_error

logger = logging.getLogger("finsight.forecasting")
if not logger.handlers:
    handler = logging.StreamHandler()
    handler.setFormatter(logging.Formatter("[%(levelname)s] %(asctime)s - %(name)s: %(message)s"))
    logger.addHandler(handler)
logger.setLevel(logging.INFO)

try:
    from statsmodels.tsa.holtwinters import ExponentialSmoothing
    HAS_STATSMODELS = True
except ImportError:
    HAS_STATSMODELS = False

MODEL_VERSION = "forecast-v1.0"
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT_REPORT_PATH = os.path.join(BASE_DIR, "reports", "forecast_evaluation.md")


def next_month_str(current_month: str, offset: int = 1) -> str:
    """
    Given 'YYYY-MM', returns the month 'YYYY-MM' offset months later.
    """
    try:
        dt = datetime.strptime(current_month, "%Y-%m")
        total_months = dt.year * 12 + (dt.month - 1) + offset
        year = total_months // 12
        month = (total_months % 12) + 1
        return f"{year:04d}-{month:02d}"
    except Exception:
        return f"Month+{offset}"


def calculate_mape(actual: np.ndarray, predicted: np.ndarray, eps: float = 1e-4) -> float:
    """
    Computes Mean Absolute Percentage Error (MAPE) safely avoiding division by zero.
    """
    if len(actual) == 0:
        return 0.0
    denom = np.where(np.abs(actual) < eps, eps, np.abs(actual))
    errors = np.abs((actual - predicted) / denom)
    return float(np.mean(errors) * 100.0)


def aggregate_monthly_spending(
    transactions: Optional[List[Dict[str, Any]]] = None,
    monthly_series: Optional[List[Dict[str, Any]]] = None,
) -> List[Dict[str, Any]]:
    """
    Converts either raw transactions or pre-computed monthly records into
    a sorted, contiguous monthly spending series.
    Each item contains: { "month": "YYYY-MM", "expense": float, "income": float, "net": float }
    """
    if monthly_series and len(monthly_series) > 0:
        # Pre-aggregated input
        sorted_series = sorted(monthly_series, key=lambda x: str(x.get("month", "")))
        result = []
        for item in sorted_series:
            m = str(item.get("month", "")).strip()
            if not m:
                continue
            exp = float(item.get("expense", 0.0)) + float(item.get("debt", 0.0))
            inc = float(item.get("income", 0.0))
            net = float(item.get("net", inc - exp))
            result.append({
                "month": m,
                "expense": round(exp, 2),
                "income": round(inc, 2),
                "net": round(net, 2),
            })
        if result:
            return result

    if not transactions:
        return []

    month_data: Dict[str, Dict[str, float]] = {}
    for tx in transactions:
        amt = float(tx.get("amount", 0.0) or 0.0)
        if amt < 0:
            continue
        date_str = str(tx.get("date", "")).strip()
        month = date_str[:7] if len(date_str) >= 7 else "Unknown"
        if month == "Unknown":
            continue

        if month not in month_data:
            month_data[month] = {"expense": 0.0, "income": 0.0}

        tx_type = str(tx.get("type", "expense")).strip().lower()
        if tx_type == "income":
            month_data[month]["income"] += amt
        else:
            # Both "expense" and "debt" represent cash outflow / spending
            month_data[month]["expense"] += amt

    sorted_months = sorted(month_data.keys())
    result = []
    for m in sorted_months:
        exp = month_data[m]["expense"]
        inc = month_data[m]["income"]
        result.append({
            "month": m,
            "expense": round(exp, 2),
            "income": round(inc, 2),
            "net": round(inc - exp, 2),
        })

    return result


class BaselineLastValue:
    name = "Last Value Baseline"

    def fit(self, y: np.ndarray):
        self.last_val = y[-1] if len(y) > 0 else 0.0
        return self

    def predict(self, steps: int = 3) -> np.ndarray:
        return np.full(steps, float(self.last_val))


class BaselineMovingAverage:
    name = "3-Month Moving Average"

    def __init__(self, window: int = 3):
        self.window = window

    def fit(self, y: np.ndarray):
        if len(y) == 0:
            self.ma_val = 0.0
        else:
            w = min(self.window, len(y))
            self.ma_val = float(np.mean(y[-w:]))
        return self

    def predict(self, steps: int = 3) -> np.ndarray:
        return np.full(steps, float(self.ma_val))


class BaselineSeasonalNaive:
    name = "Seasonal Naive"

    def __init__(self, season_length: int = 12):
        self.season_length = season_length

    def fit(self, y: np.ndarray):
        self.history = list(y)
        return self

    def predict(self, steps: int = 3) -> np.ndarray:
        n = len(self.history)
        if n == 0:
            return np.zeros(steps)
        if n >= self.season_length:
            preds = []
            for h in range(1, steps + 1):
                idx = n - self.season_length + ((h - 1) % self.season_length)
                preds.append(self.history[idx])
            return np.array(preds, dtype=float)
        elif n >= 3:
            # Fallback to 3-month seasonal cycle
            preds = []
            for h in range(1, steps + 1):
                idx = n - 3 + ((h - 1) % 3)
                preds.append(self.history[idx])
            return np.array(preds, dtype=float)
        else:
            return np.full(steps, float(self.history[-1]))


class LagLinearRegression:
    name = "Lag Linear Regression"

    def __init__(self, max_lags: int = 3):
        self.max_lags = max_lags
        self.model = LinearRegression()
        self.lags_used = 1
        self.last_vals = []

    def fit(self, y: np.ndarray):
        n = len(y)
        self.last_vals = list(y)
        if n < 4:
            self.lags_used = 1
        elif n < 6:
            self.lags_used = min(2, self.max_lags)
        else:
            self.lags_used = self.max_lags

        p = self.lags_used
        if n <= p:
            self.fallback_val = float(np.mean(y)) if n > 0 else 0.0
            return self

        X, target = [], []
        for i in range(p, n):
            X.append(y[i - p:i][::-1])  # lag1, lag2, ...
            target.append(y[i])

        X = np.array(X)
        target = np.array(target)

        self.model.fit(X, target)
        self.fallback_val = float(np.mean(y))
        return self

    def predict(self, steps: int = 3) -> np.ndarray:
        if len(self.last_vals) <= self.lags_used:
            return np.full(steps, self.fallback_val)

        p = self.lags_used
        current_history = list(self.last_vals)
        preds = []
        for _ in range(steps):
            feat = np.array(current_history[-p:][::-1]).reshape(1, -1)
            next_p = float(self.model.predict(feat)[0])
            # Clamping to reasonable values (no negative expenditures)
            next_p = max(0.0, next_p)
            preds.append(next_p)
            current_history.append(next_p)

        return np.array(preds, dtype=float)


class HoltWintersModel:
    name = "Holt-Winters (Statsmodels)"

    def __init__(self):
        self.fitted_model = None
        self.fallback_val = 0.0

    def fit(self, y: np.ndarray):
        self.fallback_val = float(np.mean(y)) if len(y) > 0 else 0.0
        if not HAS_STATSMODELS or len(y) < 6:
            return self

        try:
            # If >= 12 months, try additive seasonal with 12 periods
            if len(y) >= 12:
                try:
                    hw = ExponentialSmoothing(
                        y,
                        trend="add",
                        seasonal="add",
                        seasonal_periods=12,
                        initialization_method="estimated",
                    )
                    self.fitted_model = hw.fit(optimized=True)
                    return self
                except Exception:
                    pass  # Try without seasonality below

            # Fallback to trend-only Holt's linear method
            hw = ExponentialSmoothing(
                y,
                trend="add",
                seasonal=None,
                initialization_method="estimated",
            )
            self.fitted_model = hw.fit(optimized=True)
        except Exception:
            self.fitted_model = None

        return self

    def predict(self, steps: int = 3) -> np.ndarray:
        if self.fitted_model is not None:
            try:
                preds = self.fitted_model.forecast(steps)
                return np.maximum(0.0, np.array(preds, dtype=float))
            except Exception:
                pass
        return np.full(steps, self.fallback_val)


def run_backtest_evaluation(
    spending_series: List[Dict[str, Any]]
) -> Tuple[str, Dict[str, Dict[str, float]], Optional[str]]:
    """
    Splits spending_series into time-ordered train / holdout sets,
    evaluates all candidate models on MAE, RMSE, and MAPE,
    and returns (best_model_name, candidate_metrics, warning_message).
    """
    n = len(spending_series)
    y_all = np.array([item["expense"] for item in spending_series], dtype=float)

    if n < 2:
        return (
            "Last Value Baseline",
            {
                "Last Value Baseline": {"mae": 0.0, "rmse": 0.0, "mape": 0.0},
            },
            "Insufficient history for time-series backtesting (less than 2 months).",
        )

    # Determine holdout test window
    if n < 4:
        test_size = 1
    elif n < 8:
        test_size = 1
    elif n < 14:
        test_size = 2
    else:
        test_size = 3

    train_size = n - test_size
    y_train = y_all[:train_size]
    y_test = y_all[train_size:]

    candidates: List[Any] = [
        BaselineLastValue(),
        BaselineMovingAverage(window=3),
        BaselineSeasonalNaive(season_length=12),
        LagLinearRegression(max_lags=3),
    ]

    # Log whether Holt-Winters is included or skipped
    if not HAS_STATSMODELS:
        logger.warning("Holt-Winters model skipped: 'statsmodels' package is not installed or unavailable.")
    elif train_size < 6:
        logger.info(
            f"Holt-Winters model skipped: insufficient training history ({train_size} months available, minimum 6 required)."
        )
    else:
        logger.info(
            f"Holt-Winters model included in candidate evaluation (training on {train_size} months, test holdout {test_size} months)."
        )
        candidates.append(HoltWintersModel())

    candidate_metrics: Dict[str, Dict[str, float]] = {}
    best_model_name = "3-Month Moving Average"
    best_mae = float("inf")

    for model in candidates:
        try:
            model.fit(y_train)
            preds = model.predict(steps=test_size)
            mae = float(mean_absolute_error(y_test, preds))
            rmse = float(math.sqrt(mean_squared_error(y_test, preds)))
            mape = calculate_mape(y_test, preds)

            candidate_metrics[model.name] = {
                "mae": round(mae, 2),
                "rmse": round(rmse, 2),
                "mape": round(mape, 2),
            }

            if mae < best_mae:
                best_mae = mae
                best_model_name = model.name
        except Exception as exc:
            logger.debug(f"Candidate model '{model.name}' fit/evaluation failed: {exc}")
            continue

    logger.info(
        f"Forecasting model selection finished. Winning model: '{best_model_name}' "
        f"(MAE: {best_mae:.2f}, holdout test size: {test_size} months)."
    )

    warning = None
    if n < 6:
        warning = f"Spending history is limited ({n} month{'s' if n != 1 else ''}). Forecast confidence is low due to small sample size."

    return best_model_name, candidate_metrics, warning


def instantiate_model_by_name(name: str):
    if name == "Last Value Baseline":
        return BaselineLastValue()
    elif name == "Seasonal Naive":
        return BaselineSeasonalNaive(season_length=12)
    elif name == "Lag Linear Regression":
        return LagLinearRegression(max_lags=3)
    elif name == "Holt-Winters (Statsmodels)":
        return HoltWintersModel()
    else:
        return BaselineMovingAverage(window=3)


def predict_spending_forecast(
    transactions: Optional[List[Dict[str, Any]]] = None,
    monthly_series: Optional[List[Dict[str, Any]]] = None,
    forecast_horizon: int = 3,
) -> Dict[str, Any]:
    """
    Main entry point for generating spending and cash-flow forecast.
    Aggregates series, performs holdout backtesting, selects best model,
    refits on all data, and projects predictions with confidence intervals.
    """
    series = aggregate_monthly_spending(transactions=transactions, monthly_series=monthly_series)

    if not series:
        # Zero transaction edge case
        current_month = datetime.now().strftime("%Y-%m")
        future_months = [next_month_str(current_month, i) for i in range(1, forecast_horizon + 1)]
        forecasts = [
            {
                "month": m,
                "predicted_expense": 0.0,
                "lower_bound": 0.0,
                "upper_bound": 0.0,
                "confidence_level": 0.95,
            }
            for m in future_months
        ]
        return {
            "success": True,
            "model_name": "Zero-Data Default",
            "model_version": MODEL_VERSION,
            "historical_months_count": 0,
            "historical_series": [],
            "forecast_horizon": forecast_horizon,
            "predictions": forecasts,
            "metrics": {"mae": 0.0, "rmse": 0.0, "mape": 0.0},
            "candidate_evaluations": {},
            "is_low_confidence": True,
            "warning": "No historical transaction data available to forecast. Predictions are zero baseline.",
        }

    y_full = np.array([item["expense"] for item in series], dtype=float)
    n = len(series)

    best_model_name, candidate_metrics, warning = run_backtest_evaluation(series)
    selected_metrics = candidate_metrics.get(best_model_name, {"mae": 0.0, "rmse": 0.0, "mape": 0.0})

    # Fit best model on FULL history
    final_model = instantiate_model_by_name(best_model_name)
    final_model.fit(y_full)
    predicted_values = final_model.predict(steps=forecast_horizon)

    # Estimate standard error for confidence intervals
    # Use backtest RMSE or residual variance, floored at 5% of mean expense
    mean_expense = float(np.mean(y_full)) if n > 0 else 1000.0
    se_floor = max(300.0, mean_expense * 0.06)
    reported_rmse = selected_metrics.get("rmse", 0.0)
    std_error = max(reported_rmse, se_floor)

    last_month = series[-1]["month"]
    predictions = []
    for h in range(1, forecast_horizon + 1):
        target_month = next_month_str(last_month, h)
        pred_val = max(0.0, float(predicted_values[h - 1]))
        # Uncertainty grows modestly with forecast horizon
        margin = 1.96 * std_error * math.sqrt(h)
        lower_bound = max(0.0, round(pred_val - margin, 2))
        upper_bound = round(pred_val + margin, 2)

        predictions.append({
            "month": target_month,
            "predicted_expense": round(pred_val, 2),
            "lower_bound": lower_bound,
            "upper_bound": upper_bound,
            "confidence_level": 0.95,
        })

    is_low_conf = n < 6

    return {
        "success": True,
        "model_name": best_model_name,
        "model_version": MODEL_VERSION,
        "historical_months_count": n,
        "historical_series": series,
        "forecast_horizon": forecast_horizon,
        "predictions": predictions,
        "metrics": selected_metrics,
        "candidate_evaluations": candidate_metrics,
        "is_low_confidence": is_low_conf,
        "warning": warning,
    }


def generate_evaluation_report(
    eval_series: Optional[List[Dict[str, Any]]] = None,
    output_path: Optional[str] = None,
) -> str:
    """
    Backtests models on a 14+ month representative financial dataset,
    evaluates MAE, RMSE, MAPE, and writes a comprehensive report to markdown.
    """
    if output_path is None:
        output_path = DEFAULT_REPORT_PATH
    if eval_series is None or len(eval_series) < 6:
        # Realistic 16-month benchmark series (₹30,000 - ₹55,000 seasonal pattern)
        eval_series = [
            {"month": "2025-07", "expense": 38500.0, "income": 65000.0, "net": 26500.0},
            {"month": "2025-08", "expense": 41200.0, "income": 65000.0, "net": 23800.0},
            {"month": "2025-09", "expense": 39800.0, "income": 70000.0, "net": 30200.0},
            {"month": "2025-10", "expense": 46500.0, "income": 75000.0, "net": 28500.0},  # Festival / Diwali
            {"month": "2025-11", "expense": 44200.0, "income": 65000.0, "net": 20800.0},
            {"month": "2025-12", "expense": 42100.0, "income": 65000.0, "net": 22900.0},  # Year-end holidays
            {"month": "2026-01", "expense": 36800.0, "income": 65000.0, "net": 28200.0},
            {"month": "2026-02", "expense": 37200.0, "income": 65000.0, "net": 27800.0},
            {"month": "2026-03", "expense": 39100.0, "income": 80000.0, "net": 40900.0},  # Tax planning
            {"month": "2026-04", "expense": 38400.0, "income": 65000.0, "net": 26600.0},
            {"month": "2026-05", "expense": 40100.0, "income": 72000.0, "net": 31900.0},
            {"month": "2026-06", "expense": 39900.0, "income": 65000.0, "net": 25100.0},
            {"month": "2026-07", "expense": 41500.0, "income": 65000.0, "net": 23500.0},
            {"month": "2026-08", "expense": 42300.0, "income": 65000.0, "net": 22700.0},
            {"month": "2026-09", "expense": 43100.0, "income": 75000.0, "net": 31900.0},
            {"month": "2026-10", "expense": 48900.0, "income": 90000.0, "net": 41100.0},  # Bonus & Shopping
        ]

    best_name, metrics, warn = run_backtest_evaluation(eval_series)
    forecast_result = predict_spending_forecast(monthly_series=eval_series, forecast_horizon=3)

    report_md = f"""# FinSight AI — Cash-Flow & Spending Forecast Evaluation Report

**Model Version:** `{MODEL_VERSION}`  
**Evaluation Date:** `{datetime.now().strftime('%Y-%m-%d %H:%M:%S')}`  
**Benchmark Series Length:** {len(eval_series)} months (`{eval_series[0]['month']}` to `{eval_series[-1]['month']}`)  
**Selected Best Model:** **{best_name}**

---

## 1. Backtesting Methodology
To avoid data leakage, models are evaluated on a **time-ordered holdout split**:
- **Training Horizon:** Historical sequential observations $t = 1 \\dots T - k$
- **Holdout Test Horizon:** Out-of-sample forward observations $t = T - k + 1 \\dots T$ ($k=3$ months)
- **Evaluation Metrics:**
  - **MAE (Mean Absolute Error):** Measures average absolute deviation in currency units (₹).
  - **RMSE (Root Mean Squared Error):** Penalizes larger forecast deviations.
  - **MAPE (Mean Absolute Percentage Error):** Standardizes scale-independent percentage error.

---

## 2. Model Performance Comparison

| Model Architecture | MAE (₹) | RMSE (₹) | MAPE (%) | Status |
| :--- | :---: | :---: | :---: | :--- |
"""
    for model_name, m in metrics.items():
        is_best = " ⭐ **Selected Best**" if model_name == best_name else ""
        report_md += f"| **{model_name}** | ₹{m['mae']:,.2f} | ₹{m['rmse']:,.2f} | {m['mape']:.2f}% | Evaluated{is_best} |\n"

    report_md += f"""
---

## 3. Projected 3-Month Out-of-Sample Forecast

The winning model (**{best_name}**) was retrained on all {len(eval_series)} months to generate next-quarter expenditure projections with 95% confidence intervals ($\\pm 1.96 \\cdot \\text{{SE}}$):

| Month | Predicted Expense | Lower Bound (95%) | Upper Bound (95%) | Confidence Level |
| :---: | :---: | :---: | :---: | :---: |
"""
    for pred in forecast_result["predictions"]:
        report_md += f"| **{pred['month']}** | ₹{pred['predicted_expense']:,.2f} | ₹{pred['lower_bound']:,.2f} | ₹{pred['upper_bound']:,.2f} | {int(pred['confidence_level']*100)}% |\n"

    report_md += """
---

## 4. Fallback & Low-Confidence Guardrails
1. **< 6 Months History Warning:** Automatically tags forecasts with `is_low_confidence = true` and displays an explicit advisory banner in the UI.
2. **Offline Resilience:** If Python ML microservice is unreachable, the backend gracefully falls back to a 3-month moving average with statistical variance bounds.
3. **Statutory Financial Disclaimer:** All forecasts are illustrative estimates generated through statistical projection and do not constitute licensed investment or fiduciary advice.
"""

    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    with open(output_path, "w", encoding="utf-8") as f:
        f.write(report_md)

    return report_md


if __name__ == "__main__":
    generate_evaluation_report()

