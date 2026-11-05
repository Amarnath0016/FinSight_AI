# FinSight AI — Production Deployment Guide

Comprehensive production deployment manual for the FinSight AI ecosystem.

---

## 1. System Architecture & Topology

```
┌────────────────────────────────────────────────────────┐
│                      End User Browser                  │
└───────────────────────────┬────────────────────────────┘
                            │ HTTPS / JWT
                            ▼
        ┌──────────────────────────────────────┐
        │        Frontend SPA (React 19)       │
        │      Vercel / Netlify / CDN          │
        └───────────────────┬──────────────────┘
                            │ API Calls (Bearer Token)
                            ▼
        ┌──────────────────────────────────────┐
        │         Backend REST API (Node 20)   │
        │         Railway / Render / Docker    │
        └───────┬──────────────────────┬───────┘
                │                      │
        Internal│ (X-API-Key)          │ TLS
                ▼                      ▼
┌─────────────────────────┐  ┌─────────────────────────┐
│ ML Microservice (Python)│  │   MongoDB Atlas Cluster │
│ Railway / Render / uvicorn│  │   Primary Database      │
└─────────────────────────┘  └─────────────────────────┘
```

---

## 2. Environment Variables Reference

### Backend (`backend/.env`)

| Variable | Required | Description | Example / Default |
|---|---|---|---|
| `NODE_ENV` | Yes | Environment mode | `production` |
| `PORT` | Yes | Express listen port | `5001` |
| `MONGODB_URI` | Yes | MongoDB Atlas connection string | `mongodb+srv://<user>:<pwd>@cluster.mongodb.net/finsight?retryWrites=true&w=majority` |
| `CLIENT_URL` | Yes | Authorized CORS origins (comma-separated) | `https://finsight.ai,https://app.finsight.ai` |
| `JWT_SECRET` | Yes | Cryptographic HMAC secret for access JWT (min 32 chars) | Generated with `crypto.randomBytes(32).toString('hex')` |
| `JWT_REFRESH_SECRET` | Yes | Cryptographic secret for refresh tokens (min 32 chars) | Generated with `crypto.randomBytes(32).toString('hex')` |
| `ML_SERVICE_URL` | Yes | Internal/Public URL of Python FastAPI service | `http://ml-service:8000` or `https://ml.finsight.railway.internal` |
| `ML_API_KEY` | Yes | Shared secret for backend-to-ML authentication | `finsight-ml-secret-key-2026` |
| `LLM_PROVIDER` | No | LLM service provider (`openai` or `gemini`) | `openai` |
| `LLM_MODEL` | No | Model identifier | `gpt-4o-mini` or `gemini-1.5-flash` |
| `LLM_API_KEY` | No | API Key for external AI model (falls back to deterministic reasoner if omitted) | `sk-proj-...` |
| `LLM_TIMEOUT_MS` | No | LLM request abort timeout in ms | `8000` |

### Frontend (`frontend/.env` or Vercel/Netlify Environment)

| Variable | Required | Description | Example / Default |
|---|---|---|---|
| `VITE_API_URL` | Yes | Base URL of deployed backend REST API | `https://api.finsight.ai` |

### ML Microservice (`ml-service/.env`)

| Variable | Required | Description | Example / Default |
|---|---|---|---|
| `PORT` | Yes | Uvicorn listen port | `8000` |
| `ML_API_KEY` | Yes | Shared secret header (`X-API-Key`) | `finsight-ml-secret-key-2026` |
| `ALLOWED_ORIGINS` | Yes | Allowed origins for CORS | `https://api.finsight.ai,http://localhost:5001` |

---

## 3. Step-by-Step Deployment Walkthrough

### Step 1: Database Setup (MongoDB Atlas)
1. Log in to [MongoDB Atlas](https://www.mongodb.com/cloud/atlas) and create an **M0 (Free)** or **M10 Dedicated** cluster.
2. Under **Database Access**, create a user (e.g. `finsight_admin`) with password and read/write privileges on `finsight`.
3. Under **Network Access**, add the IP addresses of your backend deployment servers, or allow `0.0.0.0/0` with strong authentication.
4. Copy the connection string format:
   ```
   mongodb+srv://finsight_admin:<password>@cluster.xxxxxx.mongodb.net/finsight?retryWrites=true&w=majority
   ```

---

### Step 2: Deploy ML Microservice (Railway / Render)

#### Option A: Railway
1. In Railway, click **New Project** → **Deploy from GitHub repo**.
2. Select repository, and set **Root Directory** to `/ml-service`.
3. Under **Settings**:
   - Build Command: `pip install -r requirements.txt`
   - Start Command: `uvicorn app.main:app --host 0.0.0.0 --port 8000`
4. Under **Variables**, add:
   - `PORT=8000`
   - `ML_API_KEY=your-secure-ml-key`
   - `ALLOWED_ORIGINS=https://api.yourdomain.com`
5. Generate a domain (e.g. `https://ml-service-production.up.railway.app`).
6. Verify deployment by probing `GET /health`.

#### Option B: Render
1. In Render, select **New Web Service** → Connect your repository.
2. Set **Root Directory** to `ml-service`, **Environment** to `Python 3`.
3. Set **Build Command** to `pip install -r requirements.txt` and **Start Command** to `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
4. Configure environment variables and deploy.

---

### Step 3: Deploy Backend API (Railway / Render)

#### Option A: Railway
1. Click **New Service** → **GitHub Repo** → Set **Root Directory** to `/backend`.
2. Under **Variables**, configure all variables from the Backend table above:
   - `MONGODB_URI`: Atlas connection string
   - `CLIENT_URL`: `https://app.yourdomain.com`
   - `JWT_SECRET`: 32+ character random string
   - `JWT_REFRESH_SECRET`: 32+ character random string
   - `ML_SERVICE_URL`: URL generated in Step 2
   - `ML_API_KEY`: Matching shared secret
3. Set **Start Command** to `npm start`.
4. Generate domain (e.g. `https://backend-production.up.railway.app`).
5. Verify `/api/health` and `/api/docs/`.

#### Option B: Render
1. Select **New Web Service** → Set **Root Directory** to `backend`, **Environment** to `Node`.
2. Build Command: `npm ci --omit=dev`.
3. Start Command: `npm start`.
4. Add environment variables and deploy.

---

### Step 4: Deploy Frontend SPA (Vercel / Netlify)

#### Option A: Vercel
1. In Vercel, click **Add New** → **Project** → Import Repository.
2. Set **Root Directory** to `frontend`.
3. Framework Preset: **Vite**.
4. Build Command: `npm run build`.
5. Output Directory: `dist`.
6. Under **Environment Variables**, add:
   - `VITE_API_URL=https://backend-production.up.railway.app`
7. Click **Deploy**.
8. For SPA routing, ensure `frontend/vercel.json` exists:
   ```json
   {
     "rewrites": [{ "source": "/(.*)", "destination": "/index.html" }]
   }
   ```

#### Option B: Netlify
1. Click **Add new site** → **Import an existing project**.
2. Base directory: `frontend`.
3. Build command: `npm run build`.
4. Publish directory: `frontend/dist`.
5. Under **Environment variables**, set `VITE_API_URL`.
6. Add `frontend/public/_redirects`:
   ```
   /*    /index.html   200
   ```

---

### Step 5: Full Container Deployment (Docker Compose)
For deploying to an AWS EC2, DigitalOcean Droplet, or self-hosted Linux VPS:

1. Clone repository to server:
   ```bash
   git clone https://github.com/amarnath-yadav/FinSight_AI.git
   cd FinSight_AI
   ```
2. Create production `.env` file in root directory with production secrets:
   ```env
   NODE_ENV=production
   PORT=5001
   FRONTEND_PORT=80
   ML_PORT=8000
   MONGO_PORT=27017
   MONGODB_URI=mongodb://mongo:27017/finsight
   CLIENT_URL=http://localhost:80,http://localhost:5173
   JWT_SECRET=your_32_character_long_production_jwt_secret_key!
   JWT_REFRESH_SECRET=your_32_character_long_refresh_token_secret!
   ML_API_KEY=your_secure_ml_service_shared_api_key_2026!
   ```
3. Build and launch all 4 services in detached mode:
   ```bash
   docker compose up -d --build
   ```
4. Verify service statuses and health checks:
   ```bash
   docker compose ps
   ```
   All containers will transition to `(healthy)` following startup:
   - `finsight-mongo` (healthy via `mongosh db.adminCommand('ping')`)
   - `finsight-ml-service` (healthy via `curl http://localhost:8000/health`)
   - `finsight-backend` (healthy via `wget http://localhost:5001/api/health`)
   - `finsight-frontend` (healthy via `wget http://localhost:80/`)
5. View container logs in real time:
   ```bash
   docker compose logs -f backend ml-service
   ```

---

## 4. Container Health Checks & Diagnostic Matrix

FinSight AI uses automated container health checks across all four microservices. Docker Compose startup order enforces `condition: service_healthy` so `backend` will not accept traffic until `mongo` and `ml-service` are fully initialized, and `frontend` waits until `backend` is healthy.

| Service | Container Name | Health Probe Command | Probe Frequency | Success Criteria |
|---|---|---|---|---|
| **MongoDB** | `finsight-mongo` | `mongosh --eval "db.adminCommand('ping')"` | 10s (timeout 5s, 5 retries) | `ok: 1` database ping reply |
| **ML Microservice** | `finsight-ml-service` | `curl -f http://localhost:8000/health` | 15s (timeout 5s, 3 retries) | HTTP 200 with `models_loaded: true` |
| **Backend API** | `finsight-backend` | `wget --no-verbose --tries=1 --spider http://localhost:5001/api/health` | 15s (timeout 5s, 3 retries) | HTTP 200 with `database.connected: true` |
| **Frontend** | `finsight-frontend` | `wget --no-verbose --tries=1 --spider http://localhost:80/` | 15s (timeout 5s, 3 retries) | HTTP 200 serving React SPA bundle |

### Inspecting Container Health Details

```bash
# View summary table with health status
docker compose ps

# Inspect detailed health check logs for a specific container
docker inspect --format='{{json .State.Health}}' finsight-backend | jq .
docker inspect --format='{{json .State.Health}}' finsight-ml-service | jq .
docker inspect --format='{{json .State.Health}}' finsight-mongo | jq .
docker inspect --format='{{json .State.Health}}' finsight-frontend | jq .
```

---

## 5. Post-Deployment Verification Checklist

Execute these checks immediately following any production release:

- [ ] **1. Service Health Probes**
  - Verify `GET https://<backend>/api/health` returns `{"success": true, "database": {"connected": true}}`.
  - Verify `GET https://<ml-service>/health` returns `{"status": "ok", "models_loaded": true}`.
  - Verify `GET https://<backend>/api/docs/` displays interactive Swagger UI.

- [ ] **2. Authentication & Session Lifecycle**
  - Register a new test user account with email and 8+ char password.
  - Confirm JWT access token is issued and refresh token cookie is set with `HttpOnly; Secure; SameSite=Strict`.
  - Log out and ensure refresh token is invalidated.

- [ ] **3. Strict User Data Isolation**
  - Register User A and User B.
  - User A creates a transaction.
  - Confirm User B cannot view, retrieve, modify, or delete User A's transaction (`404 Not Found`).

- [ ] **4. CSV Statement Staging & Upload**
  - Navigate to `/upload` in frontend.
  - Drag and drop a sample 10-row CSV statement.
  - Verify preview staging table displays parsed counts, invalid row warnings, and valid transactions.
  - Click **Import** and verify transactions persist to MongoDB and redirect to Dashboard.

- [ ] **5. Financial Health Scoring & Dashboard KPIs**
  - Confirm Dashboard displays 5 URL-synced KPI cards (Income, Expenses, Savings Rate, Debt Ratio, Health Score).
  - Verify health score radial gauge renders score (0-100) and 5 weighted components.

- [ ] **6. Machine Learning Predictions**
  - Visit **Cluster Insights** (`/clusters`): confirm user's spending persona is rendered with PCA 2D coordinates.
  - Visit **Risk & Anomalies** (`/risk`): confirm risk probability bars and Isolation Forest outlier detection table.
  - Visit **Cash-Flow Forecast** (`/forecast`): confirm 3-month forward projection chart with confidence intervals.

- [ ] **7. Grounded AI Copilot & RAG**
  - Visit `/copilot`: submit question `"What is my financial health score?"`.
  - Confirm response is grounded on user's real transactions with zero hallucinated figures.
  - Confirm `### Based on your data:` is explicitly separated from `### General education:`.
  - Confirm mandatory educational disclaimer appears at the end.
  - Click **Clear Conversation** and confirm conversation thread resets cleanly.
