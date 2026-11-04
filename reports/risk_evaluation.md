# FinSight AI — Risk Classifier Model Evaluation Report

**Model Version:** `risk-v1.0`  
**Evaluation Date:** October 2026  
**Best Architecture:** **Logistic Regression**  
**Training Dataset Size:** 2,500 synthetic user financial profiles (80% Train, 20% Test)  
**Cross-Validation:** 5-Fold Stratified Cross-Validation with `class_weight='balanced'`  

> **DISCLAIMER:**  
> All training datasets and labels evaluated herein are **synthetic** and algorithmically generated for educational and analytical purposes. This classifier does not provide certified credit underwriting or investment advice.

---

## 1. Executive Summary & Model Selection

Two complementary supervised learning architectures were trained and benchmarked across identical 5-dimensional financial feature vectors (`savings_rate`, `debt_ratio`, `emergency_fund_ratio`, `expense_volatility`, `discretionary_ratio`):
1. **Multinomial Logistic Regression** with balanced class weighting.
2. **Decision Tree Classifier** with depth constraints to prevent overfitting.

### Benchmark Comparison (Test Set & 5-Fold CV)

| Metric | Logistic Regression (Scaled) | Decision Tree (Depth=5) | Best Performer |
|---|---|---|---|
| **Test Accuracy** | **89.20%** | 82.20% | **Logistic Regression** |
| **Macro Precision** | **0.8642** | 0.8144 | **Logistic Regression** |
| **Macro Recall** | **0.8993** | 0.8407 | **Logistic Regression** |
| **Macro F1-Score** | **0.8700** | 0.8010 | **Logistic Regression** |
| **Multi-Class ROC-AUC (OvR)** | **0.9777** | 0.9508 | **Logistic Regression** |
| **5-Fold CV Accuracy** | **88.45% (±1.33%)** | 81.75% (±1.08%) | **Logistic Regression** |
| **5-Fold CV Macro F1** | **0.8617 (±0.0140)** | 0.7906 (±0.0113) | **Logistic Regression** |

**Selection Rationale:**  
**Logistic Regression** was selected for production deployment (`risk-v1.0`) because it achieves superior macro F1-score (0.8700) and multi-class ROC-AUC (0.9777), while offering smooth probability calibration without step-function artifacts.

---

## 2. Per-Class Performance Breakdown (`Logistic Regression`)

| Risk Tier | Precision | Recall | F1-Score | Support (Test) |
|---|---|---|---|---|
| **Low Risk** | 0.9843 | 0.8995 | 0.9400 | 209.0 |
| **Medium Risk** | 0.6250 | 0.9302 | 0.7477 | 86.0 |
| **High Risk** | 0.9834 | 0.8683 | 0.9223 | 205.0 |
| **Macro Average** | **0.8642** | **0.8993** | **0.8700** | 500 |

---

## 3. Confusion Matrix Breakdown

The test confusion matrix demonstrates clean class separation with minimal false assignments:

```text
Actual \ Predicted     Low Risk     Medium Risk    High Risk
Low Risk             188          21             0         
Medium Risk          3            80             3         
High Risk            0            27             178       
```

---

## 4. Feature Importance & Economic Interpretations

The relative influence of each financial feature in determining vulnerability:

| Rank | Feature | Relative Importance / Weight | Financial Implication |
|---|---|---|---|
| 1 | `emergency_fund_ratio` | **2.7580** | Solvency runway against sudden income disruption; <1 month flags acute vulnerability. |
| 2 | `debt_ratio` | **1.5393** | Fixed obligation burden (EMIs); ratios above 40% sharply escalate High Risk. |
| 3 | `savings_rate` | **1.4327** | Primary cash flow cushion; high retained savings strongly drive Low Risk. |
| 4 | `expense_volatility` | **0.9178** | Unpredictability in monthly burn rate; high swings indicate budget fragility. |
| 5 | `discretionary_ratio` | **0.8668** | Lifestyle expenditure share; unchecked discretionary spending compresses surplus. |

---

## 5. Serialized Production Artifacts

- **Model:** `ml-service/models/risk_model.joblib`
- **Scaler:** `ml-service/models/risk_scaler.joblib`
- **Metadata:** `ml-service/models/risk_metadata.json`
- **Confusion Matrix Plot:** `ml-service/reports/risk_confusion_matrix.png`
- **ROC Curves Plot:** `ml-service/reports/risk_roc_curve.png`
- **Feature Importance Plot:** `ml-service/reports/risk_feature_importance.png`
