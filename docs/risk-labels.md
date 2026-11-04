# FinSight AI — Synthetic Financial Risk Classification Rules & Methodology

> **IMPORTANT DISCLAIMER:**
> All profiles, feature generation rules, thresholds, and risk labels described herein are **100% synthetic** and algorithmically generated. They are developed strictly for academic demonstration, educational budgeting guidance, and machine-learning benchmarking in FinSight AI. They do **not** constitute licensed credit underwriting, actuarial assessments, or professional financial advice.

---

## 1. Objective & Purpose

Retail personal finance management requires identifying when an individual's spending and debt habits cross from sustainable into financially vulnerable territory. FinSight AI trains supervised machine-learning classifiers (Logistic Regression and Decision Trees) to predict a multi-class risk status:
- **Low Risk:** Resilient cash flow, consistent savings surplus, safe debt load, and adequate emergency reserves.
- **Medium Risk:** Moderate financial stability, manageable but noticeable debt or spending volatility, modest safety buffer.
- **High Risk:** Deficit or near-zero savings, elevated debt obligations (DTI), negligible emergency fund, or erratic discretionary spikes.

---

## 2. Engineered Input Features

To eliminate direct label leakage, the models are trained **only** on five standardized engineered features extracted from historical transactions:

| Feature Name | Type | Range (Standard) | Description |
|---|---|---|---|
| `savings_rate` | Float | `[-1.0, 1.0]` | Net retained savings divided by gross income: `(income - expense - debt) / income` |
| `debt_ratio` | Float | `[0.0, 1.5+]` | Debt obligations (EMIs/loans) divided by gross income: `debt / income` |
| `emergency_fund_ratio` | Float | `[0.0, 12.0+]` | Total net liquid savings divided by average monthly essential expenses (months of runway) |
| `expense_volatility` | Float | `[0.0, 1.5+]` | Coefficient of variation ($CV = \frac{\sigma}{\mu}$) of month-to-month total expenditures |
| `discretionary_ratio` | Float | `[0.0, 1.0]` | Proportion of expenses categorized as non-essential (dining, entertainment, shopping, travel) |

---

## 3. Synthetic Profile Cohort Generation ($N = 2500$)

To reflect diverse socio-economic realities without violating user privacy, we generate 2,500 synthetic user spending profiles drawn from four realistic population clusters:

1. **Prudent Savers (~35% of dataset):**
   - Savings Rate: $\mathcal{N}(0.35, 0.10)$ clamped to $[0.15, 0.70]$
   - Debt-to-Income: $\mathcal{N}(0.12, 0.08)$ clamped to $[0.0, 0.30]$
   - Emergency Fund Runway: $\mathcal{N}(5.5, 1.8)$ months clamped to $[2.0, 12.0]$
   - Expense Volatility: $\mathcal{N}(0.12, 0.05)$ clamped to $[0.03, 0.25]$
   - Discretionary Ratio: $\mathcal{N}(0.22, 0.06)$ clamped to $[0.08, 0.38]$

2. **Moderate / Middle-Income Balance (~35% of dataset):**
   - Savings Rate: $\mathcal{N}(0.15, 0.08)$ clamped to $[0.02, 0.28]$
   - Debt-to-Income: $\mathcal{N}(0.28, 0.10)$ clamped to $[0.08, 0.50]$
   - Emergency Fund Runway: $\mathcal{N}(2.2, 0.9)$ months clamped to $[0.5, 4.5]$
   - Expense Volatility: $\mathcal{N}(0.25, 0.08)$ clamped to $[0.10, 0.45]$
   - Discretionary Ratio: $\mathcal{N}(0.35, 0.08)$ clamped to $[0.18, 0.55]$

3. **Strained / Overleveraged Borrowers (~20% of dataset):**
   - Savings Rate: $\mathcal{N}(-0.05, 0.12)$ clamped to $[-0.50, 0.10]$
   - Debt-to-Income: $\mathcal{N}(0.52, 0.14)$ clamped to $[0.30, 0.95]$
   - Emergency Fund Runway: $\mathcal{N}(0.6, 0.5)$ months clamped to $[0.0, 1.8]$
   - Expense Volatility: $\mathcal{N}(0.40, 0.12)$ clamped to $[0.20, 0.75]$
   - Discretionary Ratio: $\mathcal{N}(0.42, 0.10)$ clamped to $[0.20, 0.65]$

4. **Volatile Discretionary Spenders (~10% of dataset):**
   - Savings Rate: $\mathcal{N}(0.05, 0.10)$ clamped to $[-0.20, 0.22]$
   - Debt-to-Income: $\mathcal{N}(0.25, 0.12)$ clamped to $[0.05, 0.45]$
   - Emergency Fund Runway: $\mathcal{N}(1.2, 0.8)$ months clamped to $[0.0, 2.8]$
   - Expense Volatility: $\mathcal{N}(0.58, 0.18)$ clamped to $[0.30, 1.20]$
   - Discretionary Ratio: $\mathcal{N}(0.62, 0.12)$ clamped to $[0.40, 0.88]$

---

## 4. Latent Risk Scoring & Non-Linear Rules

To model real-world economic interactions, we first calculate a continuous latent vulnerability index $V$:

$$V = - 2.8 \times \text{savings\_rate} + 3.0 \times \text{debt\_ratio} - 0.45 \times \min(\text{emergency\_fund}, 6.0) + 1.6 \times \text{volatility} + 1.4 \times \text{discretionary}$$

### Non-linear Stress Multipliers:
1. **Compounding Default Trap:** If `debt_ratio > 0.45` **and** `savings_rate < 0.05`, add $+1.2$ to $V$.
2. **Buffer Insulation:** If `emergency_fund >= 5.0` **and** `savings_rate >= 0.25`, subtract $-0.8$ from $V$.
3. **Lifestyle Creep Risk:** If `discretionary_ratio > 0.50` **and** `savings_rate < 0.10`, add $+0.6$ to $V$.

---

## 5. Preventing Direct Label Leakage (Noise Injection)

If labels were assigned strictly via deterministic thresholding, a Decision Tree would trivially memorize exact split points. To prevent artificial overfitting and ensure realistic generalization:

1. **Latent Gaussian Noise:**
   $$\tilde{V} = V + \epsilon, \quad \text{where } \epsilon \sim \mathcal{N}(0, 0.35^2)$$
2. **Feature Observation Jitter:**
   Each input feature receives small continuous observational noise ($\pm 3\%$) representing measurement error in categorization.
3. **Borderline Label Flipping (3% Probability):**
   For profiles near decision boundaries ($|\tilde{V} - \text{threshold}| < 0.20$), a 3% random flip is introduced, simulating human evaluator disagreement or unexpected real-world financial circumstances.

---

## 6. Threshold Partitioning

The noisy continuous vulnerability score $\tilde{V}$ is partitioned into three discrete risk classes:

```mermaid
flowchart LR
    A["Noisy Score Ṽ"] --> B{"Ṽ ≤ -0.25"}
    B -->|Yes| C["Low Risk (Class 0)"]
    B -->|No| D{"-0.25 < Ṽ ≤ 0.65"}
    D -->|Yes| E["Medium Risk (Class 1)"]
    D -->|No| F["High Risk (Class 2)"]
```

- **Low Risk ($\tilde{V} \le -0.25$):** ~36% of profiles. Solvent, high resilience.
- **Medium Risk ($-0.25 < \tilde{V} \le 0.65$):** ~39% of profiles. Stable baseline, vulnerable to prolonged shocks.
- **High Risk ($\tilde{V} > 0.65$):** ~25% of profiles. Immediate vulnerability, high debt load, or zero emergency buffer.

---

## 7. Model Versioning & Pipeline Governance

- Training Script: `ml-service/app/risk_classifier.py`
- Model Version: `"risk-v1.0"`
- Serialized Artifacts:
  - `ml-service/models/risk_model.joblib`
  - `ml-service/models/risk_scaler.joblib`
  - `ml-service/models/risk_metadata.json`
- Test Suite: `ml-service/tests/test_risk_classifier.py`
