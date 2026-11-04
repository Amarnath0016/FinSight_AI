# FinSight AI — Cash-Flow & Spending Forecast Evaluation Report

**Model Version:** `forecast-v1.0`  
**Evaluation Date:** `2026-11-04 11:39:20`  
**Benchmark Series Length:** 16 months (`2025-07` to `2026-10`)  
**Selected Best Model:** **Seasonal Naive**

---

## 1. Backtesting Methodology
To avoid data leakage, models are evaluated on a **time-ordered holdout split**:
- **Training Horizon:** Historical sequential observations $t = 1 \dots T - k$
- **Holdout Test Horizon:** Out-of-sample forward observations $t = T - k + 1 \dots T$ ($k=3$ months)
- **Evaluation Metrics:**
  - **MAE (Mean Absolute Error):** Measures average absolute deviation in currency units (₹).
  - **RMSE (Root Mean Squared Error):** Penalizes larger forecast deviations.
  - **MAPE (Mean Absolute Percentage Error):** Standardizes scale-independent percentage error.

---

## 2. Model Performance Comparison

| Model Architecture | MAE (₹) | RMSE (₹) | MAPE (%) | Status |
| :--- | :---: | :---: | :---: | :--- |
| **Last Value Baseline** | ₹3,266.67 | ₹4,395.45 | 6.91% | Evaluated |
| **3-Month Moving Average** | ₹4,266.67 | ₹5,182.02 | 9.16% | Evaluated |
| **Seasonal Naive** | ₹2,266.67 | ₹2,439.95 | 5.06% | Evaluated ⭐ **Selected Best** |
| **Lag Linear Regression** | ₹3,803.33 | ₹5,035.67 | 8.07% | Evaluated |
| **Holt-Winters (Statsmodels)** | ₹5,532.58 | ₹6,318.09 | 11.98% | Evaluated |

---

## 3. Projected 3-Month Out-of-Sample Forecast

The winning model (**Seasonal Naive**) was retrained on all 16 months to generate next-quarter expenditure projections with 95% confidence intervals ($\pm 1.96 \cdot \text{SE}$):

| Month | Predicted Expense | Lower Bound (95%) | Upper Bound (95%) | Confidence Level |
| :---: | :---: | :---: | :---: | :---: |
| **2026-11** | ₹44,200.00 | ₹39,351.94 | ₹49,048.06 | 95% |
| **2026-12** | ₹42,100.00 | ₹35,243.81 | ₹48,956.19 | 95% |
| **2027-01** | ₹36,800.00 | ₹28,402.91 | ₹45,197.09 | 95% |

---

## 4. Fallback & Low-Confidence Guardrails
1. **< 6 Months History Warning:** Automatically tags forecasts with `is_low_confidence = true` and displays an explicit advisory banner in the UI.
2. **Offline Resilience:** If Python ML microservice is unreachable, the backend gracefully falls back to a 3-month moving average with statistical variance bounds.
3. **Statutory Financial Disclaimer:** All forecasts are illustrative estimates generated through statistical projection and do not constitute licensed investment or fiduciary advice.
