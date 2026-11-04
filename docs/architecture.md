
# FinSight AI — System Architecture

## 1. Architecture Overview

```mermaid
flowchart TB
    U[User] <--> FE[React + Vite Frontend]
    FE <-->|HTTP / JSON| BE[Node.js + Express Backend]

    BE <--> DB[(MongoDB Atlas)]

    BE <-->|ML API / JSON| ML[Python FastAPI Service]
    ML --> MODEL[Scikit-learn Models]

    BE <-->|Authorized requests| AI[AI Copilot Provider]
    BE --> LOG[Application Logs and Errors]

    subgraph Frontend
        FE
    end

    subgraph Backend
        BE
        LOG
    end

    subgraph Data
        DB
    end

    subgraph Machine Learning
        ML
        MODEL
    end
```

## 2. Main Components

| Component | Responsibility |
|---|---|
| React frontend | User interface, forms, dashboard and charts |
| Express backend | API routes, authentication, validation and business logic |
| MongoDB Atlas | Persistent storage for users and transaction records |
| FastAPI service | Machine-learning inference endpoints |
| Scikit-learn | Clustering, anomaly detection and forecasting models |
| AI Copilot provider | Generates explanations using authorized financial summaries |

## 3. Data Flow — Level 0

```mermaid
flowchart LR
    U[User] -->|Transaction CSV and questions| S((FinSight AI))
    S -->|Dashboard and insights| U
    S <-->|Authorized data storage| DB[(MongoDB)]
    S <-->|Prediction requests and results| ML[ML Service]
```

## 4. Data Flow — Level 1

```mermaid
flowchart TD
    U[User] --> P1[1. Authentication]
    P1 <--> DB[(MongoDB)]

    U --> P2[2. Upload CSV]
    P2 --> P3[3. Validate and Normalize]
    P3 -->|Valid transactions| P4[4. Store Transactions]
    P3 -->|Invalid data| ERR[Return Validation Errors]
    P4 <--> DB

    DB --> P5[5. Calculate Financial Analytics]
    P5 --> P6[6. Generate Dashboard Results]

    P5 --> P7[7. Request ML Predictions]
    P7 <--> ML[FastAPI ML Service]
    ML --> P8[8. Prepare Insights]
    P8 --> P6

    U --> P9[9. Ask AI Copilot]
    P9 --> P10[10. Retrieve Authorized Summaries]
    P10 <--> DB
    P10 --> AI[AI Provider]
    AI --> P11[11. Return Explanation]

    U --> P12[12. What-If Simulation]
    P12 --> P13[13. Pure In-Memory Recomputation]
    P13 <--> DB
    P13 --> P14[14. Delta Analysis & Prescriptions]
    P14 --> U
    P14 -.->|Optional Save| DB

    P6 --> U
    P11 --> U
    ERR --> U
```

## 5. Extended Data Model

```mermaid
erDiagram
    USER ||--o{ TRANSACTION : owns
    USER ||--o{ BUDGET : configures
    USER ||--o{ SCENARIO : saves
    USER ||--o{ FINANCIAL_PROFILE : generates
    USER ||--o{ HEALTH_SCORE : records
    USER ||--o{ MODEL_RESULT : stores

    USER {
        ObjectId id PK
        string name
        string email UK
        string passwordHash
        datetime createdAt
    }

    TRANSACTION {
        ObjectId id PK
        ObjectId userId FK "Index {userId, date, createdAt}, {userId, category, date}, {userId, type, date}"
        string title "max 150 chars"
        string merchant "optional, max 150 chars"
        number amount "min 0.01"
        string type "income | expense | debt"
        string category "max 100 chars"
        string date "YYYY-MM-DD"
        datetime createdAt
    }

    FINANCIAL_PROFILE {
        ObjectId id PK
        ObjectId userId FK "Index {userId, period}, {userId, calculatedAt}"
        string period "e.g. 2026-10, all-time"
        json features "ratios, totals, rates"
        datetime calculatedAt
    }

    HEALTH_SCORE {
        ObjectId id PK
        ObjectId userId FK "Index {userId, createdAt}"
        number totalScore "0 - 100"
        array components "breakdown of score weights"
        string formulaVersion "default 1.0"
        string explanation
        datetime createdAt
    }

    MODEL_RESULT {
        ObjectId id PK
        ObjectId userId FK "Index {userId, type, createdAt}"
        string type "segmentation, forecast, anomaly"
        json output "model inferences & metrics"
        string modelVersion "default 1.0"
        datetime createdAt
    }

    BUDGET {
        ObjectId id PK
        ObjectId userId FK "Unique Index {userId, category}"
        string category
        number monthlyLimit
        datetime createdAt
    }

    SCENARIO {
        ObjectId id PK
        ObjectId userId FK
        string name
        string description
        json adjustments
        json simulatedOutcome
        datetime createdAt
    }
```

## 6. Advanced Query & Aggregation Architecture

### 6.1 Transaction Pagination & Multi-Criteria Filtering
`GET /api/transactions` supports:
- **Pagination**: `page` (default 1), `limit` (default 20, max 500, or `all`). Returns `{ success: true, count, data, meta: { total, page, pages, limit } }`.
- **Compound Sorting**: `sortBy` (`date`, `amount`, `title`, `merchant`, `category`, `type`), `order` (`desc` or `asc`).
- **Targeted Filters**: `type` (`income`, `expense`, `debt`), `category`, `from`, `to` (date boundaries).
- **Search**: Case-insensitive regex across `title`, `merchant`, and `category`.

### 6.2 MongoDB Aggregation Pipelines ($match First)
All analytics pipelines enforce strict user-isolation by placing `{ $match: { userId: ObjectId(req.user.id) } }` as the primary execution stage, ensuring optimal index scan performance and zero-leakage security:
1. **Monthly Breakdown (`GET /api/analytics/monthly`)**:
   - `$match` on `userId`
   - `$project` `$substrCP: ["$date", 0, 7]` for month string
   - `$group` by month with conditional sums for `income`, `expense`, and `debt`
   - Computes `net = income - (expense + debt)`
   - `$sort` chronologically by month
2. **Category Aggregations (`GET /api/analytics/categories`)**:
   - `$match` on `userId` and optional `type` / date boundaries
   - `$group` by category calculating `totalAmount` and `count`
   - `$sort` by `totalAmount: -1`
3. **Top Merchants Aggregations (`GET /api/analytics/top-merchants`)**:
   - `$match` on `userId` and `type: { $in: ["expense", "debt"] }`
   - `$project` `merchantName` falling back to `title` if merchant is unspecified
   - `$group` by merchant with `$sum: "$amount"` and `$addToSet: "$category"`
   - `$sort` by `totalSpent: -1` and `$limit` to top entries

### 6.3 CSV Deduplication Hashing
To prevent duplicate records from inflating analytics, CSV imports run duplicate detection against the persistent database:
- Generates a deterministic SHA-256 hash: `hash(userId + "|" + date + "|" + amount.toFixed(2) + "|" + title.toLowerCase() + "|" + type.toLowerCase())`.
- Compares against existing database transaction hashes and current batch records.
- Returns transparent counts: `{ insertedCount, skippedCount, counts: { inserted, skipped } }`.

### 6.4 Machine Learning Microservice & Dimensionality Reduction
The machine learning intelligence layer is decoupled into a dedicated Python FastAPI microservice:
- **Architecture Modules:**
  - `app/preprocess.py`: Canonical feature ordering (`monthly_income`, `monthly_expense`, `savings_rate`, `expense_ratio`, `discretionary_ratio`) ensuring strict parity between offline training and real-time inference.
  - `app/model_loader.py`: Cached, thread-safe joblib artifact loading for `kmeans_model.joblib`, `scaler.joblib`, `pca_model.joblib`, and `metadata.json`.
  - `app/schemas.py`: Pydantic validation schemas for spending features, prediction responses, and PCA projections.
  - `app/main.py`: FastAPI server protected by `X-API-Key` header authentication (`ML_API_KEY`) and strict CORS whitelisting.
- **Unsupervised K-Means Clustering ($k=3$):**
  - Evaluated across $k \in [2, 6]$ using Inertia (Elbow method), Silhouette Score ($0.4053$), and Davies-Bouldin Index ($1.0131$).
  - Selected $k=3$ matching real-world personal finance archetypes: Disciplined Savers, Balanced Spenders, and High-Outflow Spenders.
  - Cluster centers are inverse-transformed to human-readable financial units (₹ and %) before assigning persona labels.
- **2D PCA Projection:**
  - 2-component Principal Component Analysis capturing **96.2%** of total dataset variance (`PC1: 70.5% | PC2: 25.7%`).
  - Enables intuitive 2D scatter visualization in `ClusterInsights.jsx` with real-time user positioning ("You Are Here").
- **Resilient Microservice Gateway:**
  - Express backend communicates via `src/services/ml.service.js` with a 5000ms timeout and exponential backoff retry policy (2 retries).
  - Implements an automated rule-based heuristic fallback if the Python service is temporarily offline or undergoing maintenance.

### 6.5 Supervised Financial Risk Classification (`risk-v1.0`)
A supervised machine learning classifier predicting multi-class insolvency and default vulnerability:
- **Engineered Features (5 Dimensions):**
  - `savings_rate`: Retained cash surplus ratio `(income - expense - debt) / income`
  - `debt_ratio`: Fixed debt burden ratio `debt / income`
  - `emergency_fund_ratio`: Liquid survival runway `net_savings / avg_monthly_essential` (in months)
  - `expense_volatility`: Outflow volatility coefficient of variation ($CV = \sigma / \mu$)
  - `discretionary_ratio`: Proportion of expenses allocated to lifestyle categories
- **Training & Benchmarking:**
  - Trained on 2,500 synthetic user financial profiles (`docs/risk-labels.md`) with non-linear interaction rules, continuous Gaussian noise ($\epsilon \sim \mathcal{N}(0, 0.35^2)$), and 3% boundary label flipping to eliminate direct label leakage.
  - Stratified 80/20 train/test split with 5-fold stratified cross-validation and `class_weight='balanced'`.
  - Multinomial Logistic Regression selected as production model (`risk-v1.0`): **89.2% Test Accuracy**, **0.8700 Macro F1**, **0.9777 Multi-Class ROC-AUC**, and zero High-to-Low classification errors in the test confusion matrix.
- **Backend & Persistence (`POST /api/ml/risk`):**
  - Authenticated Express controller computes real-time user features via `featureEngineering.service.js`, queries the ML microservice, and stores predictions in the `ModelResult` collection with `type: "risk_classification"`.
- **Frontend Visualization (`RiskAnomalies.jsx`):**
  - Displays predicted risk tier (Low/Medium/High), continuous risk index (0–100), softmax probability distribution, test-set confusion matrix, and relative feature importance ranking.

### 6.6 Unsupervised Transaction Anomaly Detection
An unsupervised isolation and statistical outlier detection engine identifying unusual expenditures, price creep, and rare merchant spikes:
- **Engineered Features per Transaction (5 Dimensions):**
  1. `amount`: Raw transaction amount in ₹.
  2. `zscore_category`: Z-score standardization of amount relative to the user's category-specific mean and standard deviation.
  3. `amount_to_category_mean_ratio`: Multiplier comparing amount against typical category spend (median/mean).
  4. `day_of_week`: Day of transaction (0 = Monday, 6 = Sunday).
  5. `merchant_frequency`: Normalized historical frequency of the merchant for the authenticated user.
- **Dual-Mode Algorithm Pipeline:**
  - **IsolationForest Mode ($\ge 30$ transactions):** Fits an `IsolationForest` on standardized 5D transaction vectors to capture complex multivariate interactions and isolation depth. Converts decision function to calibrated 0–100 scores.
  - **Statistical Fallback Mode ($< 30$ transactions):** Evaluates category-specific and global Interquartile Range ($Q3 + 2.0 \times IQR$) and Z-score ($z \ge 2.5$) thresholds to prevent overfitting on sparse transaction logs.
- **Explainability & Human Reasons:**
  - Generates clear plain-English reasons (e.g. `"Amount (₹16,000) is 4.2x your usual Food spending"` or `"Unusually high amount for Travel (Z-score: 3.4σ above average)"`).
- **Feedback Loop & User Isolation:**
  - Users can click `"Mark as Normal"` on `RiskAnomalies.jsx` via `PATCH /api/transactions/:id/anomaly-feedback`, persisting `isAnomaly: false` and `anomalyFeedback: "marked_normal"`.
  - The endpoint enforces strict IDOR protection (`userId: req.user.id`), preventing cross-user state mutation.
  - Marked-normal transactions are automatically respected and excluded from future re-flagging.

## 7. Security Principles

- Store password hashes, never plain-text passwords.
- Keep secrets in environment variables.
- Validate uploaded files and all API inputs.
- Restrict every user's records to that authenticated user.
- Do not expose database credentials or AI provider keys to the frontend.
- Use synthetic or anonymized data during development.
- Treat ML predictions and AI explanations as estimates, not guaranteed financial advice.

## 8. Architecture Decisions

- Use REST APIs for frontend-to-backend communication.
- Use JSON for API responses.
- Use MongoDB with Mongoose for data persistence.
- Keep the ML service separate from the Express backend.
- Start with explainable calculations before adding complex ML models.
- Store only the analytics results that need persistence; calculate simple summaries when appropriate.
- Review data retention and privacy requirements before storing sensitive financial records.
