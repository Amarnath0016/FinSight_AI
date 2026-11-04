# FinSight AI — Financial Health Score Engine

## 1. Executive Summary & Philosophy
FinSight AI evaluates personal financial wellness through a deterministic, explainable, multi-pillar model (**Formula Version 2.0.0**). Rather than treating financial health as a simple cash-in versus cash-out ratio, this model synthesizes:
1. **Savings Velocity** (30% weight)
2. **Debt Service Burden** (25% weight)
3. **Liquidity / Emergency Cushion** (20% weight)
4. **Expenditure Volatility & Predictability** (15% weight)
5. **Budgetary Balance** (10% weight)

The final score ranges strictly between **0 and 100**, mapping to intuitive qualitative labels:
- **80 – 100**: *Excellent*
- **65 – 79**: *Good*
- **50 – 64**: *Fair*
- **35 – 49**: *Needs Attention*
- **0 – 34**: *At Risk*

---

## 2. Pillar Architecture & Weights

| Pillar | Metric | Formula | Weight | Benchmark Target |
|---|---|---|---|---|
| **1. Savings Rate** | Net Savings / Total Income | $\frac{\text{Income} - (\text{Expense} + \text{Debt})}{\text{Income}}$ | **30 pts** | $\ge 20\%$ (Standard 50/30/20 rule), $\ge 30\%$ top tier |
| **2. Debt Burden (DTI)** | Total Debt / Total Income | $\frac{\text{Monthly Debt Payments}}{\text{Monthly Income}}$ | **25 pts** | $0\%$ (Debt-free), $\le 36\%$ (Banking standard) |
| **3. Emergency Buffer** | Months of Essential Costs | $\frac{\text{Net Savings}}{\text{Monthly Essential Outflows}}$ | **20 pts** | $3.0 - 6.0$ months liquid reserve |
| **4. Spending Volatility** | Coefficient of Variation (CV) | $\frac{\sigma_{\text{expenses}}}{\mu_{\text{expenses}}}$ | **15 pts** | $\text{CV} \le 0.10$ (Disciplined, predictable budget) |
| **5. Spending Balance** | Expense-to-Income Ratio | $\frac{\text{Total Expenses}}{\text{Total Income}}$ | **10 pts** | $\le 50\%$ needs envelope |

$$\text{Total Health Score} = \sum_{i=1}^5 \text{Component Points}_i \quad (0 \le \text{Score} \le 100)$$

---

## 3. Detailed Scoring Brackets

### Pillar 1: Savings Rate (Max: 30 points)
Measures the proportion of gross income retained after all expenses and debt service:
- **$\ge 30.0\%$**: 30 points *(Exceptional wealth accumulation)*
- **$20.0\% - 29.9\%$**: 25 points *(Strong alignment with 50/30/20 guidelines)*
- **$15.0\% - 19.9\%$**: 20 points *(Good baseline savings)*
- **$10.0\% - 14.9\%$**: 15 points *(Fair savings)*
- **$5.0\% - 9.9\%$**: 10 points *(Modest savings)*
- **$> 0.0\% - 4.9\%$**: 5 points *(Minimal cushion)*
- **$\le 0.0\%$**: 0 points *(Spending exceeds or consumes entire income)*

### Pillar 2: Debt-to-Income / DTI (Max: 25 points)
Evaluates fixed debt repayments (EMIs, auto loans, personal loans, mortgages) against income:
- **$0.0\%$ (No debt)**: 25 points *(Debt-free standing)*
- **$\le 15.0\%$**: 22 points *(Very low debt pressure)*
- **$15.1\% - 28.0\%$**: 18 points *(Healthy front-end DTI)*
- **$28.1\% - 36.0\%$**: 14 points *(Acceptable standard banking limit)*
- **$36.1\% - 45.0\%$**: 8 points *(Elevated debt burden)*
- **$> 45.0\%$**: 2 points *(Critical debt strain)*
- *Zero income with debt*: 0 points

### Pillar 3: Emergency Fund Buffer (Max: 20 points)
Calculates how many months of essential living expenses (Housing, Groceries, Utilities, Healthcare, Debt service) current accumulated savings can sustain:
- **$\ge 6.0$ months**: 20 points *(Full 6-month resilience buffer)*
- **$4.5 - 5.9$ months**: 17 points *(Substantial safety net)*
- **$3.0 - 4.4$ months**: 14 points *(Standard baseline recommended by financial advisors)*
- **$2.0 - 2.9$ months**: 10 points *(Growing buffer)*
- **$1.0 - 1.9$ months**: 6 points *(Starter emergency cushion)*
- **$> 0.0 - 0.9$ months**: 3 points *(Cushion under 1 month)*
- **$\le 0.0$ months**: 0 points *(No emergency reserve)*

### Pillar 4: Expenditure Volatility (Max: 15 points)
Calculates the Coefficient of Variation ($\text{CV} = \sigma / \mu$) across monthly expenses:
- **$\text{CV} \le 0.10$** (or $\le 1$ month of baseline records): 15 points *(Highly predictable expenditures)*
- **$0.11 - 0.20$**: 12 points *(Stable spending pattern)*
- **$0.21 - 0.35$**: 9 points *(Moderate month-to-month fluctuations)*
- **$0.36 - 0.50$**: 5 points *(Unstable spending swings)*
- **$> 0.50$**: 2 points *(Erratic spending spikes)*

### Pillar 5: Spending Balance (Max: 10 points)
Evaluates total non-debt expenses as a percentage of income:
- **$\le 50.0\%$**: 10 points *(Leaves 50% for savings, debt paydown, and investments)*
- **$50.1\% - 70.0\%$**: 8 points *(Comfortable balance)*
- **$70.1\% - 85.0\%$**: 5 points *(Tight budget constraints)*
- **$85.1\% - 100.0\%$**: 2 points *(Break-even / paycheck-to-paycheck)*
- **$> 100.0\%$**: 0 points *(Living in structural deficit)*

---

## 4. Mathematical Edge Case Protections
The backend implementation in `backend/src/services/featureEngineering.service.js` guarantees mathematical safety:
- **Zero Income**: Sets savings rate and spending balance to `0` without attempting division by zero.
- **One Month of Records**: Sets expense variance to `0` and assigns the baseline consistency score (15 pts).
- **No Debt**: Automatically assigns top points (25 pts) for debt-free users.
- **Uncategorized Transactions**: Automatically grouped under `"Uncategorized"` without generating `NaN` or unparsed keys.
- **Finite Guarantees**: All outputs are clamped and rounded to finite decimals.

---

## 5. Persistence, Caching & History Architecture

```mermaid
flowchart TD
    TX[Transactions In DB] --> FE[featureEngineering.service.js]
    FE -->|Extracted Features| HS[healthScore.service.js]
    FE -->|Feature Snapshot| FP[(FinancialProfile Cache)]
    HS -->|Score Record| HSD[(HealthScore History)]
    HS --> API[GET /api/health-score]
    HSD --> HIST[GET /api/health-score/history]
    API --> UI[React Frontend FinancialHealthCard]
```

1. **`FinancialProfile` Caching**:
   - Each calculation updates or creates a monthly snapshot in `FinancialProfile` (`userId`, `period: "YYYY-MM"`, `features`, `calculatedAt`).
2. **`HealthScore` Progression**:
   - Every calculation persists a historical record in `HealthScore` (`userId`, `totalScore`, `components`, `formulaVersion`, `explanation`, `createdAt`).
   - Allows users to visualize their month-over-month score improvement over time.

---

## 6. API Reference

### `GET /api/health-score`
- **Authentication**: `Bearer <JWT_ACCESS_TOKEN>`
- **Response**:
```json
{
  "success": true,
  "data": {
    "score": 84,
    "label": "Excellent",
    "formulaVersion": "2.0.0",
    "components": [
      {
        "key": "savings",
        "name": "Savings Rate",
        "weight": 30,
        "maxScore": 30,
        "score": 25,
        "value": "24.5%",
        "explanation": "Healthy savings rate of 24.5% (Strong (20% - 30%))."
      },
      {
        "key": "debt",
        "name": "Debt Burden (DTI)",
        "weight": 25,
        "maxScore": 25,
        "score": 22,
        "value": "11.2%",
        "explanation": "Manageable debt obligation at 11.2% of income (Very Low (<15%))."
      },
      {
        "key": "emergencyFund",
        "name": "Emergency Fund Buffer",
        "weight": 20,
        "maxScore": 20,
        "score": 14,
        "value": "3.8 mo",
        "explanation": "Current savings can cover 3.8 months of essential living costs."
      },
      {
        "key": "volatility",
        "name": "Spending Stability",
        "weight": 15,
        "maxScore": 15,
        "score": 15,
        "value": "CV 6.4%",
        "explanation": "Low expense volatility (CV 6.4%), indicating disciplined budgeting."
      },
      {
        "key": "spendingBalance",
        "name": "Spending Balance",
        "weight": 10,
        "maxScore": 10,
        "score": 8,
        "value": "64.3%",
        "explanation": "Expenditures consume 64.3% of income (Balanced (<= 70%))."
      }
    ],
    "explanation": "Your overall financial health is rated Excellent (84/100)...",
    "improvementTips": [
      {
        "priority": "medium",
        "title": "Build a 3-month emergency safety net",
        "advice": "Keep 3 to 6 months of mandatory living expenses liquid."
      }
    ],
    "transactionCount": 42
  }
}
```

### `GET /api/health-score/history`
- **Authentication**: `Bearer <JWT_ACCESS_TOKEN>`
- **Query Params**: `limit` (default: 20, max: 50)
- **Response**: Returns array of historical `HealthScore` snapshots sorted by `createdAt: -1`.

---

## 7. Educational Disclaimer
The FinSight AI Health Score is an automated educational metric intended to illustrate financial concepts like savings pacing, emergency buffers, and debt management. It does not replace advice from a registered financial planner or certified accountant.
