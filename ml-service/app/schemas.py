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

