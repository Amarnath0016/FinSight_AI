from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any


class HealthResponse(BaseModel):
    status: str = "ok"
    service: str = "FinSight AI ML Microservice"
    version: str = "1.0.0"
    models_loaded: bool


class SpendingFeatures(BaseModel):
    monthly_income: float = Field(..., ge=0, description="Average monthly income")
    monthly_expense: float = Field(..., ge=0, description="Average monthly expense")
    savings_rate: float = Field(..., description="Savings rate percentage (income - expense)/income * 100")
    expense_ratio: float = Field(..., ge=0, description="Expense to income ratio percentage")
    discretionary_ratio: float = Field(default=0.3, ge=0.0, le=1.0, description="Ratio of discretionary spending to total expenses")


class SegmentationResponse(BaseModel):
    success: bool = True
    cluster_id: int
    cluster_name: str
    description: str
    recommendation: str
    profile_summary: Dict[str, Any]
    model_version: str = "kmeans-v1.0"
    pca_coordinates: Optional[Dict[str, float]] = None


class PcaPoint(BaseModel):
    x: float
    y: float
    cluster_id: int
    cluster_name: str


class CentroidPca(BaseModel):
    cluster_id: int
    cluster_name: str
    x: float
    y: float
    features: Dict[str, float]


class PcaPointsResponse(BaseModel):
    success: bool = True
    n_points: int
    explained_variance_ratio: List[float]
    total_explained_variance: float
    pca_points: List[PcaPoint]
    centroids: List[CentroidPca]
    cluster_sizes: Dict[str, int]
    metrics: Dict[str, Any]


class AnomalyItem(BaseModel):
    transaction_id: str
    amount: float
    category: str
    is_anomaly: bool
    anomaly_score: float
    reason: Optional[str] = None


class TransactionInputItem(BaseModel):
    id: Optional[str] = None
    _id: Optional[str] = None
    transaction_id: Optional[str] = None
    amount: float = Field(..., ge=0, description="Transaction amount")
    category: str = Field(default="Uncategorized", description="Category of transaction")
    date: str = Field(default="2026-01-01", description="Date string YYYY-MM-DD")
    merchant: Optional[str] = Field(default="", description="Merchant name")
    title: Optional[str] = Field(default="", description="Transaction title")
    type: Optional[str] = Field(default="expense", description="Transaction type")


class AnomalyDetectRequest(BaseModel):
    transactions: List[TransactionInputItem]
    contamination: Optional[float] = Field(default=0.06, ge=0.01, le=0.5)


class AnomalyFlaggedItem(BaseModel):
    id: str
    amount: float
    category: str
    date: str
    merchant: Optional[str] = ""
    title: Optional[str] = ""
    is_anomaly: bool
    anomaly_score: float
    reason: str
    features: Optional[Dict[str, Any]] = None


class AnomalyDetectResponse(BaseModel):
    success: bool = True
    method: str
    total_analyzed: int
    anomalies_detected: int
    flagged_transactions: List[AnomalyFlaggedItem]
    all_transactions: Optional[List[AnomalyFlaggedItem]] = None



class RiskFeatures(BaseModel):
    savings_rate: float = Field(..., description="Net savings rate fraction or percentage")
    debt_ratio: float = Field(default=0.0, ge=0.0, description="Debt to income ratio")
    emergency_fund_ratio: float = Field(default=0.0, ge=0.0, description="Months of emergency reserve")
    expense_volatility: float = Field(default=0.0, ge=0.0, description="Coefficient of variation of monthly expenses")
    discretionary_ratio: float = Field(default=0.30, ge=0.0, le=1.0, description="Proportion of discretionary expenditures")


class FeatureContributionItem(BaseModel):
    feature: str
    label: str
    user_value: float
    importance_score: float
    direction: Optional[str] = "neutral"


class RiskPredictionResponse(BaseModel):
    success: bool = True
    predicted_class: str = Field(..., description="Risk class: Low, Medium, or High")
    probabilities: Dict[str, float] = Field(..., description="Class probabilities")
    risk_score: float = Field(..., description="Continuous 0-100 risk score")
    top_contributing_features: List[FeatureContributionItem] = Field(..., description="Top contributing features")
    recommendations: List[str] = Field(default_factory=list, description="Educational guidance recommendations")
    model_version: str = "risk-v1.0"
    model_architecture: Optional[str] = None


class RiskModelInfoResponse(BaseModel):
    success: bool = True
    model_version: str = "risk-v1.0"
    best_model_architecture: str
    class_names: List[str]
    class_distribution: Dict[str, int]
    evaluation_metrics: Dict[str, Any]
    feature_importance_ranking: List[Dict[str, Any]]


# ============================================================================
# Forecasting Schemas
# ============================================================================

class MonthlySpendingRecord(BaseModel):
    month: str
    expense: float = Field(..., ge=0)
    income: Optional[float] = 0.0
    net: Optional[float] = 0.0


class ForecastRequest(BaseModel):
    monthly_series: Optional[List[MonthlySpendingRecord]] = None
    transactions: Optional[List[TransactionInputItem]] = None
    forecast_horizon: Optional[int] = Field(default=3, ge=1, le=12)


class MonthPrediction(BaseModel):
    month: str
    predicted_expense: float
    lower_bound: float
    upper_bound: float
    confidence_level: float = 0.95


class ForecastResponse(BaseModel):
    success: bool = True
    model_name: str
    model_version: str = "forecast-v1.0"
    historical_months_count: int
    historical_series: List[Dict[str, Any]] = Field(default_factory=list)
    forecast_horizon: int = 3
    predictions: List[MonthPrediction]
    metrics: Dict[str, float] = Field(default_factory=dict)
    candidate_evaluations: Dict[str, Dict[str, float]] = Field(default_factory=dict)
    is_low_confidence: bool = False
    warning: Optional[str] = None


# ============================================================================
# Transaction Categorization Schemas
# ============================================================================

class CategorizeItem(BaseModel):
    text: Optional[str] = Field(default="", description="Free-form narration or text")
    narration: Optional[str] = Field(default="", description="Raw bank narration")
    title: Optional[str] = Field(default="", description="Cleaned transaction title")
    merchant: Optional[str] = Field(default="", description="Extracted merchant name")
    type: Optional[str] = Field(default="expense", description="Transaction type")


class CategorizeRequest(BaseModel):
    text: Optional[str] = Field(default="", description="Free-form narration or text")
    narration: Optional[str] = Field(default="", description="Raw bank narration")
    title: Optional[str] = Field(default="", description="Cleaned transaction title")
    merchant: Optional[str] = Field(default="", description="Extracted merchant name")
    type: Optional[str] = Field(default="expense", description="Transaction type")
    items: Optional[List[CategorizeItem]] = Field(
        default=None, description="Optional batch of transactions to categorize"
    )


class CategorizePredictionItem(BaseModel):
    category: str
    confidence: float
    raw_predicted_category: Optional[str] = None


class CategorizeResponse(BaseModel):
    success: bool = True
    category: str
    confidence: float
    model_version: str = "categorizer-v1.0"
    predictions: List[CategorizePredictionItem] = Field(default_factory=list)


