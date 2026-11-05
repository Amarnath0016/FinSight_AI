# FinSight AI — Comprehensive Architectural & Data Flow Diagrams
**Document Version:** 2.0  
**Scope:** Final Year B.Tech IT Engineering Project Documentation  
**Format:** GitHub-Flavored Markdown with Native Mermaid Diagrams

---

## Table of Contents
1. [DFD Level 0 — Context Diagram](#1-dfd-level-0--context-diagram)
2. [DFD Level 1 — Detailed Decomposition Diagram](#2-dfd-level-1--detailed-decomposition-diagram)
3. [System Use-Case Diagram](#3-system-use-case-diagram)
4. [Entity-Relationship (ER) Diagram](#4-entity-relationship-er-diagram)
5. [Machine Learning & AI Pipeline Diagram](#5-machine-learning--ai-pipeline-diagram)
6. [End-to-End Request-Flow & Sequence Diagram](#6-end-to-end-request-flow--sequence-diagram)

---

## 1. DFD Level 0 — Context Diagram

The Level 0 Data Flow Diagram (Context Diagram) establishes the boundaries of the **FinSight AI Personal Finance Intelligence System**, highlighting the interactions between external entities (User, Bank Statements, and Third-Party Infrastructure) and the centralized platform.

```mermaid
graph TD
    %% External Entities
    USER["👤 Authenticated User<br/>(Browser / Client App)"]
    CSV_SOURCE["📄 Bank Statement Source<br/>(CSV / Banking Export)"]
    ATLAS["☁️ MongoDB Atlas Cloud<br/>(Encrypted Persistence)"]
    EXT_AUTH["🛡️ Cryptographic Auth Engine<br/>(Bcrypt & JWT Refresh Store)"]

    %% Central Process
    SYSTEM(["⚙️ 0.0<br/>FinSight AI Platform<br/>(Express 5 Gateway + Python ML Microservice)"])

    %% Data Flows
    USER -->|"1. User Credentials & Registration"| SYSTEM
    USER -->|"2. Financial Queries & Chat Prompts"| SYSTEM
    USER -->|"3. Budget Caps & Scenario Parameters"| SYSTEM
    CSV_SOURCE -->|"4. Raw Multi-Format Bank Statement CSV"| SYSTEM

    SYSTEM -->|"5. Authenticated Session (Bearer Token & httpOnly Cookie)"| USER
    SYSTEM -->|"6. Financial Health Score (0-100) & 5-Pillar Breakdown"| USER
    SYSTEM -->|"7. ML Spending Clusters, Risk Tier & Anomaly Alerts"| USER
    SYSTEM -->|"8. 3-Month Cash-Flow Forecast & Copilot Responses"| USER
    SYSTEM -->|"9. Interactive Previews & Spending Visualizations"| USER

    SYSTEM <-->|"10. User-Scoped Mongoose Queries & Atomic Writes"| ATLAS
    SYSTEM <-->|"11. Hash Comparison & Token Invalidation"| EXT_AUTH

    classDef entity fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#f8fafc;
    classDef process fill:#0f172a,stroke:#10b981,stroke-width:3px,color:#f8fafc;
    class USER,CSV_SOURCE,ATLAS,EXT_AUTH entity;
    class SYSTEM process;
```

---

## 2. DFD Level 1 — Detailed Decomposition Diagram

The Level 1 Data Flow Diagram decomposes the central system into its **7 primary functional modules**, tracing data flow across intermediate data stores ($D1 \dots D6$).

```mermaid
graph TB
    %% External Entities
    CLIENT["👤 User Client (React 19)"]
    BANK_CSV["📄 Bank CSV Statement"]

    %% Data Stores
    D1[("D1: Users Collection")]
    D2[("D2: Transactions Collection")]
    D3[("D3: Budgets Collection")]
    D4[("D4: Scenarios Collection")]
    D5[("D5: Conversations Collection")]
    D6[("D6: Serialized ML Models (Joblib)")]

    %% Sub-Processes
    P1["1.0<br/>Authentication & Session<br/>(JWT + Refresh Cookie)"]
    P2["2.0<br/>Ingestion & CSV Stream<br/>(csv-parse + Sanitizer)"]
    P3["3.0<br/>Transaction CRUD &<br/>Zero-Trust Scoping"]
    P4["4.0<br/>Financial Analytics &<br/>Health Score Engine"]
    P5["5.0<br/>Python ML Microservice<br/>(FastAPI on Port 8000)"]
    P6["6.0<br/>What-If Simulation &<br/>Goal Feasibility Engine"]
    P7["7.0<br/>Grounded AI Copilot &<br/>Anti-Hallucination RAG"]

    %% Flows for P1: Auth
    CLIENT -->|"Register / Login / Refresh"| P1
    P1 <-->|"Verify Email & Pass Hash"| D1
    P1 -->|"Issue Access Token & Cookie"| CLIENT

    %% Flows for P2: CSV Ingestion
    BANK_CSV -->|"Raw File Upload"| P2
    P2 -->|"Parsed Valid Rows / Errors"| CLIENT
    CLIENT -->|"Commit Valid Records"| P2
    P2 -->|"Bulk Insert Scoped Transactions"| D2

    %% Flows for P3: Transactions
    CLIENT -->|"Create / Update / Delete Tx"| P3
    P3 <-->|"Scoped Queries (userId = req.user.id)"| D2
    P3 -->|"Filtered Transaction Roster"| CLIENT

    %% Flows for P4: Analytics & Health Score
    D2 -->|"Aggregated Outflows & Inflows"| P4
    D3 <-->|"Budget Limits & Caps"| P4
    P4 -->|"Health Score & Pacing Warnings"| CLIENT

    %% Flows for P5: ML Microservice
    D2 -->|"Engineered Behavioral Features"| P5
    D6 <-->|"Model Inference (KMeans, Risk, IsoForest, Forecast)"| P5
    P5 -->|"Clusters, Risk Tier, Forecast, Anomalies"| CLIENT

    %% Flows for P6: What-If Simulation
    CLIENT -->|"Hypothetical Delta Params"| P6
    D2 -.->|"Baseline Snapshot (Read-Only)"| P6
    P6 -->|"Pure Mathematical Deltas & Goal Projections"| CLIENT
    P6 <-->|"Save / Load Scenario"| D4

    %% Flows for P7: AI Copilot
    CLIENT -->|"User Question Prompt"| P7
    D2 -.->|"Verified User Facts Snapshot"| P7
    D5 <-->|"Persist & Retrieve Chat Turns"| P7
    P7 -->|"Grounded Response + Sources Badge"| CLIENT

    classDef proc fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc;
    classDef store fill:#1e293b,stroke:#f59e0b,stroke-width:2px,color:#f8fafc;
    classDef ext fill:#111827,stroke:#10b981,stroke-width:2px,color:#f8fafc;
    class P1,P2,P3,P4,P5,P6,P7 proc;
    class D1,D2,D3,D4,D5,D6 store;
    class CLIENT,BANK_CSV ext;
```

---

## 3. System Use-Case Diagram

The Use-Case diagram details the functional capabilities exposed to the **Authenticated Investor / Budgeter**, the **Guest User**, and the **System Automated Schedulers**.

```mermaid
flowchart LR
    %% Actors
    GUEST["👤 Guest User"]
    USER["👤 Authenticated User"]
    SYSTEM["🤖 Microservice / Engine"]

    %% Guest Use Cases
    subgraph UC_GUEST ["Public / Onboarding Scope"]
        UC_REG(["Register Account"])
        UC_LOG(["Login & Acquire Tokens"])
        UC_DOCS(["Inspect OpenAPI Documentation"])
    end

    %% Authenticated Scope
    subgraph UC_AUTH ["Personal Finance Management Scope"]
        UC_CSV(["Upload & Preview Bank CSV"])
        UC_TX(["Manage Transactions (CRUD)"])
        UC_SCORE(["View Financial Health Score (5 Pillars)"])
        UC_SPEND(["Inspect Spending & Merchant Exposure"])
        UC_BUDGET(["Configure Monthly Category Budgets"])
        UC_SUBS(["Monitor Subscriptions & Price Creep"])
        UC_SIM(["Run Predictive What-If Simulation"])
        UC_CHAT(["Query Grounded AI Copilot"])
        UC_THEME(["Toggle Dark / Light Mode Theme"])
        UC_PRINT(["Export Printable Financial Statement"])
    end

    %% ML System Scope
    subgraph UC_ML ["Machine Learning Intelligence Scope"]
        UC_CLUST(["Infer Behavioral Spending Cluster (k=3)"])
        UC_RISK(["Evaluate Multi-Class Risk Tier (Logistic Reg)"])
        UC_ANOM(["Detect Outlier Expenses (Isolation Forest)"])
        UC_FC(["Project 3-Month Cash Flow (Holt-Winters / Naive)"])
    end

    %% Actor Relationships
    GUEST --> UC_REG
    GUEST --> UC_LOG
    GUEST --> UC_DOCS

    USER --> UC_LOG
    USER --> UC_CSV
    USER --> UC_TX
    USER --> UC_SCORE
    USER --> UC_SPEND
    USER --> UC_BUDGET
    USER --> UC_SUBS
    USER --> UC_SIM
    USER --> UC_CHAT
    USER --> UC_THEME
    USER --> UC_PRINT

    UC_SCORE -.->|Includes| UC_TX
    UC_SPEND -.->|Includes| UC_TX
    UC_SIM -.->|Requires Inference| UC_RISK
    UC_SIM -.->|Requires Inference| UC_FC

    SYSTEM --> UC_CLUST
    SYSTEM --> UC_RISK
    SYSTEM --> UC_ANOM
    SYSTEM --> UC_FC

    classDef actor fill:#1e293b,stroke:#38bdf8,stroke-width:2px,color:#f8fafc;
    classDef usecase fill:#0f172a,stroke:#10b981,stroke-width:1.5px,color:#f8fafc;
    class GUEST,USER,SYSTEM actor;
    class UC_REG,UC_LOG,UC_DOCS,UC_CSV,UC_TX,UC_SCORE,UC_SPEND,UC_BUDGET,UC_SUBS,UC_SIM,UC_CHAT,UC_THEME,UC_PRINT,UC_CLUST,UC_RISK,UC_ANOM,UC_FC usecase;
```

---

## 4. Entity-Relationship (ER) Diagram

The Entity-Relationship diagram maps out all persistent database collections, data types, primary keys, foreign key references, and compound performance indexes.

```mermaid
erDiagram
    USER ||--o{ TRANSACTION : "owns (1:N)"
    USER ||--o{ BUDGET : "configures (1:N)"
    USER ||--o{ SCENARIO : "simulates (1:N)"
    USER ||--o{ CONVERSATION : "conducts (1:N)"
    USER ||--o{ REFRESH_TOKEN : "authorizes (1:N)"

    USER {
        ObjectId _id PK "Unique user identifier"
        string name "User display name"
        string email UK "Unique normalized email address"
        string passwordHash "Bcrypt hashed password (cost=10)"
        string role "User role ('user' | 'admin')"
        datetime createdAt "Account registration timestamp"
        datetime updatedAt "Last profile update timestamp"
    }

    TRANSACTION {
        ObjectId _id PK "Unique transaction identifier"
        ObjectId userId FK "Index ref -> USER._id"
        string title "Descriptive label (max 100 chars)"
        number amount "Monetary value (positive float)"
        string type "Enum: 'income' | 'expense' | 'debt'"
        string category "Normalized spending category"
        string merchant "Identified entity or counterparty"
        date date "Transaction occurrence date"
        boolean isAnomaly "Flagged by Isolation Forest"
        number anomalyScore "Normalized outlier score (-1 to 1)"
        boolean isSubscription "Recurring subscription flag"
        datetime createdAt "Record insertion timestamp"
    }

    BUDGET {
        ObjectId _id PK "Unique budget cap identifier"
        ObjectId userId FK "Index ref -> USER._id"
        string category "Budgeted expense category"
        number monthlyLimit "Maximum authorized monthly spend"
        string monthYear "Target period (YYYY-MM)"
        datetime createdAt "Budget creation timestamp"
    }

    SCENARIO {
        ObjectId _id PK "Unique scenario identifier"
        ObjectId userId FK "Index ref -> USER._id"
        string name "Descriptive scenario name"
        json adjustments "Income deltas, category cuts, new loans"
        json simulatedOutcome "Computed deltas, risk tier, health score"
        datetime createdAt "Scenario save timestamp"
    }

    CONVERSATION {
        ObjectId _id PK "Unique chat session identifier"
        ObjectId userId FK "Index ref -> USER._id"
        array messages "Embedded array of turn objects"
        datetime updatedAt "Timestamp of most recent message"
    }

    REFRESH_TOKEN {
        ObjectId _id PK "Unique session token record"
        ObjectId userId FK "Index ref -> USER._id"
        string tokenHash "SHA-256 hashed refresh token"
        datetime expiresAt "TTL index expiration timestamp"
        boolean revoked "Manual revocation status"
    }
```

### Database Indexing Specifications
- **`transactions` Compound Index 1:** `{ userId: 1, date: -1, createdAt: -1 }` (powers timeline pacing and paginated feeds).
- **`transactions` Compound Index 2:** `{ userId: 1, category: 1 }` (powers category breakdown and budget aggregation).
- **`budgets` Compound Index:** `{ userId: 1, category: 1, monthYear: 1 }` (enforces unique monthly category caps).
- **`refresh_tokens` TTL Index:** `{ expiresAt: 1 }` with `expireAfterSeconds: 0` for automatic MongoDB garbage collection.

---

## 5. Machine Learning & AI Pipeline Diagram

This diagram visualizes the dual data-science pipeline: the **Offline Training & Validation Workflow** and the **Real-Time Online Inference Engine**.

```mermaid
flowchart TD
    subgraph DataGen ["1. Data Engineering & Synthetic Profiling"]
        GEN["Synthetic Behavioral Generator<br/>(2,500 Multi-Archetype Profiles)"]
        FE["Feature Extraction Pipeline<br/>• savings_rate<br/>• debt_ratio<br/>• emergency_fund_ratio<br/>• expense_volatility<br/>• discretionary_ratio"]
        SCALE["StandardScaler Normalization<br/>(Mean=0, Unit Variance)"]
        GEN --> FE --> SCALE
    end

    subgraph Training ["2. Offline Machine Learning Training"]
        direction TB
        KMEANS_TR["Unsupervised K-Means ($k=3$)<br/>• Elbow Inertia Analysis<br/>• Silhouette Score = 0.428"]
        PCA_TR["PCA Dimensionality Reduction<br/>(2D Projection for Visualizer)"]
        LOGREG_TR["Supervised Risk Classifier<br/>• Multinomial Logistic Regression<br/>• 5-Fold Stratified CV (F1=0.870, AUC=0.978)"]
        ISOF_TR["Isolation Forest Outlier Model<br/>• Contamination = 0.05, 50 Trees"]
        FORECAST_TR["Time-Series Model Selection<br/>• Benchmark: Holt-Winters vs Naive vs Linear<br/>• Holdout Horizon: 3-Month Out-of-Sample"]

        SCALE --> KMEANS_TR & LOGREG_TR & ISOF_TR & FORECAST_TR
        KMEANS_TR --> PCA_TR
    end

    subgraph Serialization ["3. Artifact Persistence"]
        JOB1[("kmeans_model.joblib<br/>kmeans_scaler.joblib")]
        JOB2[("risk_model.joblib<br/>risk_scaler.joblib")]
        JOB3[("reports/*.png<br/>evaluation.md")]
        KMEANS_TR --> JOB1
        LOGREG_TR --> JOB2
        PCA_TR & ISOF_TR & FORECAST_TR --> JOB3
    end

    subgraph OnlineInference ["4. Real-Time Online Microservice (FastAPI Port 8000)"]
        REQ["Express API Gateway Gateway Call<br/>(X-API-Key Authenticated)"]
        PYDANTIC["Pydantic Schema Validation<br/>(Feature Clamping & Type Safety)"]
        DISPATCH{"Endpoint Router"}

        REQ --> PYDANTIC --> DISPATCH
        DISPATCH -->|"/segmentation/predict"| INF_KMEANS["K-Means Archetype Predictor"]
        DISPATCH -->|"/risk/predict"| INF_RISK["Multi-Class Risk Predictor"]
        DISPATCH -->|"/anomalies/detect"| INF_ANOM["Isolation Forest Anomaly Scorer"]
        DISPATCH -->|"/forecast/predict"| INF_FC["Seasonal Naive / Holt-Winters Forecaster"]

        JOB1 -.-> INF_KMEANS
        JOB2 -.-> INF_RISK
    end

    subgraph CopilotPipeline ["5. Grounded AI Copilot & Knowledge Retrieval"]
        CHAT_IN["User Prompt Input"]
        SANITIZER["Regex Prompt Injection Sanitizer<br/>(Neutralizes System Overrides)"]
        FACTS["Authenticated MongoDB Context Builder<br/>(Income, Expenses, Health Score, Clusters)"]
        RAG_KB["In-Memory RAG Financial Knowledge Base<br/>(50/30/20 Rule, Debt Avalanche, Buffers)"]
        GROUNDER["Anti-Hallucination Grounding Validator<br/>(Mandatory Disclaimer + Sources Tag)"]

        CHAT_IN --> SANITIZER
        SANITIZER --> FACTS & RAG_KB
        FACTS & RAG_KB --> GROUNDER
        GROUNDER --> CHAT_OUT["Verified Structured Response"]
    end

    classDef stage fill:#0f172a,stroke:#38bdf8,stroke-width:2px,color:#f8fafc;
    classDef artifact fill:#1e293b,stroke:#f59e0b,stroke-width:2px,color:#f8fafc;
    class DataGen,Training,OnlineInference,CopilotPipeline stage;
    class Serialization artifact;
```

---

## 6. End-to-End Request-Flow & Sequence Diagram

This sequence diagram depicts an authenticated client requesting a **What-If Simulation with Real-Time ML Risk Assessment and 3-Month Outflow Forecasting**.

```mermaid
sequenceDiagram
    autonumber
    actor User as 👤 User Client (React 19)
    participant Gateway as 🚪 Express 5 API Gateway (:5001)
    participant Auth as 🛡️ Auth & Token Middleware
    participant Mongo as ☁️ MongoDB Atlas
    participant ML as 🐍 FastAPI ML Service (:8000)
    participant Sim as 🧮 Simulation Engine

    User->>Gateway: POST /api/scenarios/simulate<br/>{ incomeDelta: +10000, categoryCuts: { Dining: 20 }, loanEmi: 5000 }<br/>Headers: Authorization: Bearer <jwt>

    Gateway->>Auth: authenticateToken(req)
    alt Token Missing or Expired
        Auth-->>User: HTTP 401 Unauthorized (Triggers Refresh Cookie Flow)
    else Token Valid
        Auth->>Gateway: req.user = { id: "usr_101" }
    end

    Gateway->>Mongo: Transaction.find({ userId: "usr_101" })<br/>Uses Index: { userId: 1, date: -1 }
    Mongo-->>Gateway: Return 101 Historical Transactions

    Gateway->>Sim: computeBaselineAndDeltas(txs, adjustments)
    Sim-->>Gateway: Baseline vs Simulated Inflow, Outflows, Savings Rate

    par Parallel Machine Learning Inferences
        Gateway->>ML: POST /risk/predict<br/>Headers: X-API-Key<br/>Body: { simulated_features }
        ML-->>Gateway: HTTP 200 { risk_tier: "Low Risk", confidence: 0.94 }
    and
        Gateway->>ML: POST /forecast/predict<br/>Headers: X-API-Key<br/>Body: { historical_series }
        ML-->>Gateway: HTTP 200 { model: "Seasonal Naive", predictions: [44200, 42100, 36800] }
    end

    alt Python ML Service Timeout (>3.5s) or Offline
        Gateway->>Gateway: Trigger Fallback Heuristics<br/>(Rule-based Risk & Moving Average Forecast)
        Gateway->>Gateway: Append isEstimated: true Badge
    end

    Gateway->>Sim: Assemble Final Response Envelope<br/>(Guarantees Zero Database Writes)
    Gateway-->>User: HTTP 200 OK<br/>{ baseline, simulated, deltas, riskTier, forecastComparison }

    User->>User: Recharts Component Renders Waterfall Deltas & Badges
```

---

*FinSight AI — Architectural Documentation Dossier. All diagrams adhere strictly to Mermaid 10.x standards.*
