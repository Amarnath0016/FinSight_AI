import os
from contextlib import asynccontextmanager
from typing import List
from fastapi import FastAPI, HTTPException, Security, status
from fastapi.security.api_key import APIKeyHeader
from fastapi.middleware.cors import CORSMiddleware

from app.schemas import (
    HealthResponse,
    SpendingFeatures,
    SegmentationResponse,
    PcaPointsResponse,
    RiskFeatures,
    RiskPredictionResponse,
    RiskModelInfoResponse,
    AnomalyDetectRequest,
    AnomalyDetectResponse,
    ForecastRequest,
    ForecastResponse,
    CategorizeRequest,
    CategorizeResponse,
)
from app.model_loader import (
    load_artifacts,
    get_metadata,
    get_risk_model,
    get_risk_scaler,
    get_risk_metadata,
    get_categorizer_model,
    get_categorizer_metadata,
)
from app.segmentation import predict_segmentation
from app.risk_classifier import predict_risk
from app.anomaly_detection import run_anomaly_detection
from app.forecasting import predict_spending_forecast
from app.categorizer import predict_categories

API_KEY_NAME = "X-API-Key"
api_key_header = APIKeyHeader(name=API_KEY_NAME, auto_error=False)

ENVIRONMENT = os.getenv("ENVIRONMENT", os.getenv("NODE_ENV", "development")).lower()
ML_API_KEY = os.getenv("ML_API_KEY", "").strip()

if ENVIRONMENT == "production" and not ML_API_KEY:
    raise RuntimeError("[FinSight ML Security] ML_API_KEY must be configured in production environment.")

if not ML_API_KEY and ENVIRONMENT != "production":
    ML_API_KEY = "finsight-dev-test-key"


async def verify_api_key(header_key: str = Security(api_key_header)):
    """
    Guards sensitive prediction and model inspection endpoints.
    Requires header X-API-Key matching configured ML_API_KEY.
    """
    if not header_key or header_key != ML_API_KEY:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing X-API-Key header",
        )
    return header_key


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Load and cache artifacts on startup
    load_artifacts()
    yield


app = FastAPI(
    title="FinSight AI ML Microservice",
    description="Microservice providing machine learning predictions (K-Means user segmentation, PCA projections)",
    version="2.0.0",
    lifespan=lifespan,
)

# Restrict CORS to backend origin and local dev endpoints
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "")
allowed_origins: List[str] = [
    origin.strip()
    for origin in allowed_origins_env.split(",")
    if origin.strip()
]
if not allowed_origins:
    allowed_origins = [
        "http://localhost:5001",
        "http://127.0.0.1:5001",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)


@app.get("/health", response_model=HealthResponse)
def health_check():
    artifacts = load_artifacts()
    return HealthResponse(
        status="ok",
        service="FinSight AI ML Microservice",
        version="2.0.0",
        models_loaded=artifacts["is_ready"],
    )


@app.post("/segmentation/predict", response_model=SegmentationResponse)
def segment_user(features: SpendingFeatures, _key: str = Security(verify_api_key)):
    try:
        return predict_segmentation(features)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/segmentation/clusters")
def get_cluster_metadata(_key: str = Security(verify_api_key)):
    meta = get_metadata()
    if not meta:
        raise HTTPException(status_code=500, detail="Metadata artifacts not loaded")
    return meta


@app.get("/segmentation/pca-points", response_model=PcaPointsResponse)
def get_pca_points(_key: str = Security(verify_api_key)):
    meta = get_metadata()
    if not meta:
        raise HTTPException(status_code=500, detail="Metadata artifacts not loaded")

    return PcaPointsResponse(
        success=True,
        n_points=len(meta.get("sample_pca_points", [])),
        explained_variance_ratio=meta.get("explained_variance_ratio", [0.0, 0.0]),
        total_explained_variance=meta.get("total_explained_variance", 0.0),
        pca_points=meta.get("sample_pca_points", []),
        centroids=meta.get("centroids_pca", []),
        cluster_sizes=meta.get("cluster_sizes", {}),
        metrics=meta.get("evaluation_metrics", {}),
    )


# ============================================================================
# Risk Classification Endpoints
# ============================================================================

@app.post("/risk/predict", response_model=RiskPredictionResponse)
def classify_financial_risk(features: RiskFeatures, _key: str = Security(verify_api_key)):
    try:
        model = get_risk_model()
        scaler = get_risk_scaler()
        meta = get_risk_metadata()
        return predict_risk(features.model_dump(), model=model, scaler=scaler, metadata=meta)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@app.get("/risk/model-info", response_model=RiskModelInfoResponse)
def get_risk_model_info(_key: str = Security(verify_api_key)):
    meta = get_risk_metadata()
    if not meta:
        raise HTTPException(status_code=500, detail="Risk classifier metadata artifacts not loaded")

    return RiskModelInfoResponse(
        success=True,
        model_version=meta.get("model_version", "risk-v1.0"),
        best_model_architecture=meta.get("best_model_architecture", "Logistic Regression"),
        class_names=meta.get("class_names", ["Low", "Medium", "High"]),
        class_distribution=meta.get("class_distribution", {}),
        evaluation_metrics=meta.get("evaluation_metrics", {}),
        feature_importance_ranking=meta.get("feature_importance_ranking", []),
    )


# ============================================================================
# Anomaly Detection Endpoints
# ============================================================================

@app.post("/anomalies/detect", response_model=AnomalyDetectResponse)
def detect_transaction_anomalies(request: AnomalyDetectRequest, _key: str = Security(verify_api_key)):
    try:
        tx_dicts = [tx.model_dump() for tx in request.transactions]
        return run_anomaly_detection(tx_dicts, contamination=request.contamination)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# Spending & Cash-Flow Forecasting Endpoints
# ============================================================================

@app.post("/forecast/predict", response_model=ForecastResponse)
def get_spending_forecast(request: ForecastRequest, _key: str = Security(verify_api_key)):
    try:
        monthly_dicts = (
            [m.model_dump() for m in request.monthly_series]
            if request.monthly_series is not None
            else None
        )
        tx_dicts = (
            [tx.model_dump() for tx in request.transactions]
            if request.transactions is not None
            else None
        )
        return predict_spending_forecast(
            transactions=tx_dicts,
            monthly_series=monthly_dicts,
            forecast_horizon=request.forecast_horizon or 3,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


# ============================================================================
# Transaction Categorization Endpoint
# ============================================================================

@app.post("/categorize/predict", response_model=CategorizeResponse)
def categorize_transactions_endpoint(request: CategorizeRequest, _key: str = Security(verify_api_key)):
    try:
        model = get_categorizer_model()
        meta = get_categorizer_metadata()
        if request.items is not None:
            items = [item.model_dump() for item in request.items]
        else:
            items = [
                {
                    "text": request.text or "",
                    "narration": request.narration or "",
                    "title": request.title or "",
                    "merchant": request.merchant or "",
                    "type": request.type or "expense",
                }
            ]
        return predict_categories(items, model=model, metadata=meta)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


