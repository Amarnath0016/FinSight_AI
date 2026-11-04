from app.preprocess import transform_features
from app.model_loader import get_model, get_scaler, get_pca, get_metadata
from app.schemas import SpendingFeatures, SegmentationResponse


def predict_segmentation(features: SpendingFeatures) -> SegmentationResponse:
    model = get_model()
    scaler = get_scaler()
    pca = get_pca()
    metadata = get_metadata() or {}

    if model is None or scaler is None:
        raise RuntimeError("ML model or scaler artifacts are missing. Run train_segmentation.py first.")

    scaled_vector = transform_features(features, scaler)
    cluster_id = int(model.predict(scaled_vector)[0])

    cluster_info = metadata.get("cluster_labels", {}).get(
        str(cluster_id),
        {
            "name": f"Segment {cluster_id}",
            "description": "Standard spending profile.",
            "recommendation": "Review your monthly income and expenses regularly to maintain financial balance.",
        }
    )

    pca_coords = None
    if pca is not None:
        coords = pca.transform(scaled_vector)[0]
        pca_coords = {"x": round(float(coords[0]), 3), "y": round(float(coords[1]), 3)}

    return SegmentationResponse(
        success=True,
        cluster_id=cluster_id,
        cluster_name=cluster_info["name"],
        description=cluster_info["description"],
        recommendation=cluster_info["recommendation"],
        profile_summary={
            "monthly_income": features.monthly_income,
            "monthly_expense": features.monthly_expense,
            "savings_rate": round(features.savings_rate, 2),
            "expense_ratio": round(features.expense_ratio, 2),
            "discretionary_ratio": round(features.discretionary_ratio, 2),
        },
        model_version=metadata.get("model_version", "kmeans-v2.0"),
        pca_coordinates=pca_coords,
    )
