# FinSight AI — Personal Finance Intelligence Platform

[![FinSight AI CI Pipeline](https://github.com/amarnath-yadav/FinSight_AI/actions/workflows/ci.yml/badge.svg)](https://github.com/amarnath-yadav/FinSight_AI/actions/workflows/ci.yml)
[![OpenAPI 3.0](https://img.shields.io/badge/OpenAPI-3.0.3-blue.svg)](docs/openapi.yaml)
[![Test Coverage](https://img.shields.io/badge/Coverage->81%25%20lines-success.svg)](backend/package.json)
[![Tests Passing](https://img.shields.io/badge/Tests-196%20passed-brightgreen.svg)](backend/tests/)
[![Docker Compose](https://img.shields.io/badge/Docker-Compose%20Verified-blue.svg)](docker-compose.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

A production-grade, distributed personal finance intelligence platform built with the MERN stack (MongoDB Atlas, Express 5, React 19, Node.js 20) and Python 3.11 FastAPI / Scikit-learn. Features unsupervised K-Means behavioral clustering, a supervised multi-class credit risk classifier, an Isolation Forest anomaly detector, time-series cash-flow forecasting, a grounded anti-hallucination AI Copilot with RAG, a pure mathematical What-If simulation engine, automated subscription detection, and an adaptive Dark/Light theme engine.

> 📖 **Comprehensive Project Report & Technical Architecture Dossier:** [docs/FINAL_PROJECT_REPORT.md](docs/FINAL_PROJECT_REPORT.md)  
> 📐 **System Diagrams (Mermaid DFD 0/1, ERD, Use-Case, ML Pipeline, Sequence):** [docs/diagrams.md](docs/diagrams.md)  
> 🎓 **Technical Viva & Defense Q&A (40 In-Depth Questions & Answers):** [docs/viva-qa.md](docs/viva-qa.md)  
> ⏱️ **8-Minute Final Project Demo Script:** [docs/demo-script.md](docs/demo-script.md)  
> 🚀 **Production Cloud Deployment Walkthrough:** [docs/deployment.md](docs/deployment.md)

---

## Key Engineering Capabilities

- **Distributed Microservice Architecture:** Express 5 REST API gateway coupled with a standalone Python 3.11 FastAPI microservice via an authenticated, circuit-breaking internal gateway with automatic offline fallback.
- **Explainable Financial Health Score (v2.0):** Deterministic 0–100 point algorithm evaluating Savings Velocity (30 pts), Debt Burden (25 pts), Emergency Cushion (20 pts), Spending Volatility (15 pts), and Spending Balance (10 pts).
- **Behavioral Spending Clustering (K-Means, $k=3$):** Normalizes user spending vectors using `StandardScaler` to segment users into *Disciplined Accumulators*, *Balanced Spenders*, or *High-Outflow Spenders* with 2D PCA visualization.
- **Supervised Risk Classification:** Multi-class Logistic Regression trained on 2,500 profiles achieving **89.2% accuracy** and **0.978 multi-class ROC-AUC**.
- **Anomaly Detection & Outflow Forecasting:** Unsupervised `IsolationForest` flagging unusual transaction amounts, combined with backtested time-series forecasting (Seasonal Naive winning with **5.06% MAPE**).
- **Zero-Mutation What-If Simulation:** Pure in-memory mathematical simulation engine modeling raises, category budget cuts, and loan EMIs with live ML risk evaluation and zero database writes.
- **Grounded Anti-Hallucination AI Copilot:** RAG assistant answering strictly from authenticated MongoDB financial facts with regex prompt injection defenses and verified **0% hallucination rate**.
- **Zero-Trust User Data Isolation:** Dual-token JWT authentication (1h access token + 7-day rolling httpOnly refresh cookie). Every query across all collections is strictly scoped by `{ userId: req.user.id }` to prevent IDOR attacks.
- **Comprehensive Test Harness:** **196 passing automated tests** across Node.js unit tests, Supertest API suites, React Vitest component tests, and Python Pytest.

---

## Project Structure

```text
FinSight_AI/
├── .github/
│   └── workflows/
│       └── ci.yml                 # GitHub Actions 4-job CI pipeline (Node, React, Python, Docker)
├── backend/                       # Express 5 REST API Gateway
│   ├── src/
│   │   ├── config/                # Database connection, CORS allow-list, fail-fast env validation
│   │   ├── controllers/           # Auth, transaction CRUD, analytics, upload, copilot, ML controllers
│   │   ├── middleware/            # JWT verification, Zod input validation, rate limiting, error handler
│   │   ├── models/                # Mongoose schemas (User, Transaction, Budget, Scenario, Conversation)
│   │   ├── routes/                # 39 REST endpoints documented in OpenAPI 3.0
│   │   ├── services/              # Health score, ML gateway, simulation, subscriptions, budgets, Copilot RAG
│   │   ├── utils/                 # ApiError, asyncHandler, financial analytics math
│   │   └── server.js              # Application entry point & graceful shutdown
│   ├── tests/                     # 51 Unit/OpenAPI tests + 49 Supertest integration tests (100 total)
│   ├── package.json
│   └── .env.example
├── frontend/                      # React 19 + Vite Single-Page Application
│   ├── src/
│   │   ├── assets/                # Branding and SVG iconography
│   │   ├── components/            # Charts (Recharts), layout, health score, modals, forms, error banners
│   │   ├── context/               # AuthContext (token refresh, session lifecycle, user state)
│   │   ├── pages/                 # Dashboard, Transactions, Spending, What-If, Clusters, Risk, Forecast, Copilot, Upload
│   │   ├── services/              # apiFetch client with 401 silent token refresh interceptor
│   │   └── utils/                 # Health score, INR currency formatting, forecast series stitchers
│   ├── tests/                     # 24 Unit tests + 31 Vitest & React Testing Library tests (55 total)
│   ├── package.json
│   ├── vite.config.js
│   └── .env.example
├── ml-service/                    # Python 3.11 FastAPI Machine Learning Microservice
│   ├── app/
│   │   ├── models/                # Pydantic request and response validation schemas
│   │   ├── services/              # Clustering (KMeans), Risk classifier, Isolation Forest, Forecasting
│   │   └── main.py                # FastAPI ASGI application & X-API-Key security gate
│   ├── models/                    # Serialized Joblib model artifacts (kmeans, risk, scalers)
│   ├── reports/                   # Model evaluation reports & PNG plots (ROC, confusion matrix, elbow, silhouette)
│   ├── scripts/                   # Model retraining automation (train_all.sh)
│   ├── tests/                     # 41 Pytest automated tests
│   ├── Dockerfile
│   ├── requirements.txt           # Pinned production dependencies
│   └── .env.example
├── docs/                          # Comprehensive Architectural & Capstone Documentation
│   ├── FINAL_PROJECT_REPORT.md    # Complete final B.Tech IT capstone report
│   ├── diagrams.md                # Mermaid DFD 0/1, ERD, Use-Case, ML Pipeline, Sequence diagrams
│   ├── openapi.yaml               # OpenAPI 3.0.3 specification covering all 39 endpoints
│   ├── deployment.md              # Step-by-step production cloud deployment guide
│   ├── demo-script.md             # Timed 8-minute presentation and defense script
│   ├── viva-qa.md                 # 40 in-depth Viva & technical defense questions and answers
│   ├── resume-bullets.md          # 6 high-impact resume bullets in Google XYZ format
│   └── branching.md               # Git branching, commit standards, and PR review workflow
├── scripts/
│   └── smoke-test.sh              # 11-step post-deployment live API verification script
├── sample-data/
│   ├── valid_transactions.csv     # 101 clean bank records with salary, rent, and diverse categories
│   └── mixed_transactions.csv     # CSV with intentional duplicates and formatting errors for validation
├── docker-compose.yml             # Orchestration for MongoDB, Backend, ML-Service, and Frontend
└── README.md
```

---

## Visual Tour & Screenshots

Capture and place your production screenshots in `docs/screenshots/` to display them here:

| Screen & Scenario | Recommended Filename | Preview Placeholder |
|---|---|:---:|
| **Portfolio Intelligence Dashboard (Dark Mode)**<br/>Real-time KPIs, 5-Pillar Health Score (`82/100`), Outflow Chart | `docs/screenshots/01_dashboard_dark.png` | ![Dashboard Dark](docs/screenshots/01_dashboard_dark.png) |
| **Portfolio Intelligence Dashboard (Light Mode)**<br/>Clean high-contrast theme showcasing the adaptive theme engine | `docs/screenshots/02_dashboard_light.png` | ![Dashboard Light](docs/screenshots/02_dashboard_light.png) |
| **Spending Breakdown & Merchant Intelligence**<br/>Category distribution donut, monthly cash pacing, and ranked merchants | `docs/screenshots/03_spending_breakdown.png` | ![Spending Breakdown](docs/screenshots/03_spending_breakdown.png) |
| **Predictive What-If Simulation Engine**<br/>Hypothetical adjustments, baseline vs simulated deltas, ML Risk comparison | `docs/screenshots/04_what_if_simulator.png` | ![What-If Simulator](docs/screenshots/04_what_if_simulator.png) |
| **Behavioral Cluster Insights**<br/>K-Means archetype persona card, 5 engineered features, 2D PCA scatter plot | `docs/screenshots/05_cluster_insights.png` | ![Cluster Insights](docs/screenshots/05_cluster_insights.png) |
| **Risk Assessment & Anomaly Detection**<br/>Multi-class Risk Tier gauge, feature weights, and Isolation Forest outliers | `docs/screenshots/06_risk_and_anomalies.png` | ![Risk & Anomalies](docs/screenshots/06_risk_and_anomalies.png) |
| **Cash-Flow & Expenditure Forecast**<br/>16-month history curve stitched to 3-month forecast with 95% confidence bands | `docs/screenshots/07_cash_flow_forecast.png` | ![Cash Flow Forecast](docs/screenshots/07_cash_flow_forecast.png) |
| **Grounded Anti-Hallucination AI Copilot**<br/>Interactive chat grounded in authenticated MongoDB facts with sources badge | `docs/screenshots/08_grounded_ai_copilot.png` | ![AI Copilot](docs/screenshots/08_grounded_ai_copilot.png) |
| **Two-Step CSV Ingestion Pipeline**<br/>Drag-and-drop dropzone, row error detection, and interactive commit preview | `docs/screenshots/09_csv_upload_preview.png` | ![CSV Upload Preview](docs/screenshots/09_csv_upload_preview.png) |
| **Interactive OpenAPI 3.0 Documentation**<br/>Swagger UI rendering all 39 documented Express routes and schemas | `docs/screenshots/10_openapi_swagger_docs.png` | ![OpenAPI Docs](docs/screenshots/10_openapi_swagger_docs.png) |

---

## Quick Start Guide

### Option A: One-Command Docker Compose (Recommended)

Run all 4 microservices (MongoDB, ML Microservice, Backend API, and Nginx Frontend) in isolated Docker containers:

```bash
# 1. Clone the repository
git clone https://github.com/amarnath-yadav/FinSight_AI.git
cd FinSight_AI

# 2. Configure root environment variables
cp .env.example .env

# 3. Launch all containers with health checks
docker compose up -d --build

# 4. Verify running services and health status
docker compose ps
```

- **Frontend Application:** `http://localhost:80` (or `http://localhost:5173` for Vite dev)
- **Backend API:** `http://localhost:5001/api/health`
- **Interactive OpenAPI Docs:** `http://localhost:5001/api/docs`
- **ML Microservice Health:** `http://localhost:8000/health`

---

### Option B: Local Multi-Terminal Development Setup

#### Prerequisites
- **Node.js:** v20.x or v22.x LTS
- **Python:** 3.11.x or 3.12.x
- **MongoDB:** Running locally or a free [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) M0 URI

#### 1. Backend Service Setup (Terminal 1)
```bash
cd backend
npm install
cp .env.example .env

# Seed 6 months of demo transactions (demo@finsight.ai / Password123!)
npm run seed

# Start Express server with auto-reload
npm run dev
```
*Backend runs at `http://localhost:5001`.*

#### 2. ML Microservice Setup (Terminal 2)
```bash
cd ml-service
python3 -m venv .venv
source .venv/bin/activate       # On Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env

# Start FastAPI ASGI server with Uvicorn
uvicorn app.main:app --port 8000 --reload
```
*ML microservice runs at `http://localhost:8000` with Swagger docs at `http://localhost:8000/docs`.*

#### 3. Frontend Client Setup (Terminal 3)
```bash
cd frontend
npm install
cp .env.example .env

# Start Vite HMR development server
npm run dev
```
*Open your browser at `http://localhost:5173`.*

---

## Environment Variables Reference

FinSight AI uses strict, fail-fast configuration validation. In production (`NODE_ENV=production`), the application refuses to start if security secrets are missing or weak.

| Variable Name | Required | Default (Dev) | Description |
|---|:---:|:---:|---|
| **`PORT`** | Optional | `5001` | Port bound by the Express backend API (injected by PaaS). |
| **`NODE_ENV`** | Optional | `development` | Runtime environment (`development`, `production`, `test`). |
| **`MONGODB_URI`** | **Yes** | `mongodb://127.0.0.1:27017/finsight` | MongoDB Atlas or local connection string. |
| **`CLIENT_URL`** | **Yes** | `http://localhost:5173` | Allowed CORS frontend origin (comma-separated for multi-origin). |
| **`JWT_SECRET`** | **Yes** | *32+ char secret* | Cryptographic HMAC-SHA256 key for signing 1h access tokens. |
| **`JWT_REFRESH_SECRET`**| **Yes** | *32+ char secret* | Cryptographic key for signing 7-day rolling refresh cookies. |
| **`ML_API_KEY`** | **Yes** | `dev-ml-secret-key-change-in-production` | Standardized shared secret between Express and FastAPI microservices. |
| **`ML_SERVICE_URL`** | Optional | `http://127.0.0.1:8000` | Internal URL for the Python FastAPI microservice. |
| **`VITE_API_URL`** | Optional | `http://localhost:5001` | Public backend URL consumed by the React client. |

---

## Utility Scripts & Machine Learning Retraining

### 1. Production Smoke-Test Suite
Run the automated 11-step end-to-end verification script against any live or local environment:
```bash
# Test local deployment
./scripts/smoke-test.sh http://localhost:5001 http://localhost:8000 http://localhost:5173

# Test live production URLs
./scripts/smoke-test.sh https://api.finsight.yourdomain.com https://ml.finsight.yourdomain.com https://finsight.yourdomain.com
```
Validates backend health, ML service status, registration, authentication, transaction creation, health score calculation, ML risk, anomalies, forecasting, Copilot chat, and **zero-trust user isolation (404 IDOR prevention)**.

### 2. Retrain All Machine Learning Models
```bash
cd ml-service
./scripts/train_all.sh
```
Executes synthetic data generation, standardizes features with `StandardScaler`, retrains K-Means ($k=3$), evaluates Logistic Regression vs Decision Tree classifiers, backtests time-series models, and regenerates all evaluation reports and plots in `ml-service/reports/`.

---

## REST API Overview (39 Documented Endpoints)

The Express backend serves an interactive OpenAPI 3.0.3 specification via Swagger UI at `/api/docs`:

```
GET  /api/health                     # Service health & MongoDB Atlas connection status
POST /api/auth/register              # User account registration
POST /api/auth/login                 # User login; returns access token & sets refresh cookie
POST /api/auth/refresh               # Silent token rotation using httpOnly cookie
POST /api/auth/logout                # Revokes refresh token & clears session
GET  /api/auth/me                    # Retrieves authenticated user profile
GET  /api/transactions               # Paginated, filtered transaction feed (user-scoped)
POST /api/transactions               # Creates a validated financial transaction
GET  /api/transactions/:id           # Reads transaction detail (enforces userId ownership)
PUT  /api/transactions/:id           # Updates transaction record (enforces userId ownership)
DELETE /api/transactions/:id         # Deletes transaction record (enforces userId ownership)
POST /api/upload/preview             # Streams and validates bank statement CSV rows
POST /api/upload/commit              # Bulk-inserts validated preview transactions
GET  /api/health-score               # 5-Pillar Financial Health Score (0-100 pts)
GET  /api/health-score/history       # Historical monthly health score trends
GET  /api/analytics/summary          # Aggregate totals, savings rate, and category shares
GET  /api/analytics/monthly-trends   # Multi-month inflow vs outflow pacing
GET  /api/subscriptions              # Algorithmic recurring bill detection & price creep
GET  /api/budgets                    # Category budget list with burn-rate velocity status
POST /api/budgets                    # Sets or updates a category monthly spending cap
POST /api/scenarios/simulate         # Pure mathematical What-If simulation + ML evaluation
GET  /api/scenarios                  # Retrieves saved user simulation scenarios
POST /api/scenarios                  # Saves a hypothetical simulation scenario
DELETE /api/scenarios/:id            # Deletes a saved simulation scenario
POST /api/copilot/chat               # Grounded RAG chat with anti-hallucination guardrails
GET  /api/copilot/history            # Retrieves persisted chat session history
DELETE /api/copilot/history          # Clears conversation session history
POST /api/ml/risk                    # Evaluates multi-class financial risk tier
GET  /api/ml/anomalies               # Isolation Forest anomaly detection feed
GET  /api/ml/forecast                # 3-month time-series expenditure projections
GET  /api/ml/cluster                 # K-Means behavioral spending archetype
GET  /api/docs                       # Interactive Swagger UI API documentation
```

---

## Running Automated Tests (196 Tests)

FinSight AI enforces continuous automated testing across all three tiers:

```bash
# ---------------------------------------------------------
# 1. Backend Test Suites (100 Tests)
# ---------------------------------------------------------
cd backend
npm test                # 51 Unit & OpenAPI Contract Parity Tests (node --test)
npm run test:api        # 49 Supertest API Integration & IDOR Security Tests
npm run test:coverage   # Full coverage runner (>81% lines threshold)

# ---------------------------------------------------------
# 2. Frontend Test Suites (55 Tests)
# ---------------------------------------------------------
cd ../frontend
npm test                # 24 Unit Tests + 31 Vitest & React Testing Library Component Tests
npm run lint            # ESLint code quality check (0 warnings, 0 errors)
npm run build           # Vite production bundle build verification

# ---------------------------------------------------------
# 3. Machine Learning Microservice Test Suites (41 Tests)
# ---------------------------------------------------------
cd ../ml-service
pytest tests            # 41 Pytest tests (FastAPI, Normalization, KMeans, Risk, Forecast)
```

**Total Verified Tests:** **196 Passing Tests (0 Failures, 0 Skipped)**.

---

## Honest Limitations

In accordance with rigorous academic and engineering integrity:

1. **Synthetic Training Data:** Public consumer banking records are strictly protected under global privacy regulations (GDPR, RBI PII rules). Our machine learning models were trained on algorithmically generated feature distributions reflecting standard consumer banking behaviors.
2. **Rule-Based Ground-Truth Risk Labels:** Ground-truth training labels for the risk classifier were derived from established financial planning benchmarks (savings rate thresholds, DTI caps, emergency fund sizing) rather than longitudinal loan default histories.
3. **In-Memory Hashed Embeddings vs. Cloud Vector DB:** The RAG Copilot uses an in-memory knowledge store with deterministic TF-IDF indexing rather than paid cloud vector databases (Pinecone, Milvus), ensuring the project remains 100% free, self-contained, and offline runnable.

---

## Responsible Financial Disclaimer

> ⚠️ **IMPORTANT EDUCATIONAL NOTICE:**  
> **FinSight AI is an educational tracking, analytical modeling, and financial self-awareness platform.** It is **not** a certified financial advisory, investment management, tax, or legal consulting service. All calculated scores, machine learning clusters, risk tiers, and time-series projections are mathematical approximations intended solely for mindful personal financial management.

---

## License

This project is licensed under the [MIT License](LICENSE).
