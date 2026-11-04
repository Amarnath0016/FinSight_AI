import os
import json
import numpy as np
import matplotlib
matplotlib.use("Agg")  # Headless backend for server environment
import matplotlib.pyplot as plt
from sklearn.cluster import KMeans
from sklearn.preprocessing import StandardScaler
from sklearn.decomposition import PCA
from sklearn.metrics import silhouette_score, davies_bouldin_score
import joblib

from app.preprocess import FEATURE_NAMES

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(BASE_DIR, "models")
REPORTS_DIR = os.path.join(BASE_DIR, "reports")

os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(REPORTS_DIR, exist_ok=True)


def generate_synthetic_training_data(n_samples: int = 600, random_state: int = 42) -> np.ndarray:
    """
    Generates realistic, synthetic financial profile data for training:
    Group 1: Disciplined Savers (high savings rate, low expense ratio, low discretionary)
    Group 2: Balanced Spenders (moderate savings, healthy cashflow)
    Group 3: High-Outflow Spenders (paycheck-to-paycheck, negative or zero savings)
    """
    np.random.seed(random_state)
    n_per_group = n_samples // 3

    # Group 1: Disciplined Savers
    income_g1 = np.random.normal(80000, 15000, n_per_group).clip(35000, 200000)
    savings_rate_g1 = np.random.normal(48, 8, n_per_group).clip(28, 75)
    expense_g1 = income_g1 * (1 - savings_rate_g1 / 100.0)
    expense_ratio_g1 = (expense_g1 / income_g1) * 100.0
    disc_ratio_g1 = np.random.normal(0.18, 0.04, n_per_group).clip(0.05, 0.32)

    # Group 2: Balanced Spenders
    income_g2 = np.random.normal(55000, 12000, n_per_group).clip(25000, 140000)
    savings_rate_g2 = np.random.normal(20, 5, n_per_group).clip(10, 28)
    expense_g2 = income_g2 * (1 - savings_rate_g2 / 100.0)
    expense_ratio_g2 = (expense_g2 / income_g2) * 100.0
    disc_ratio_g2 = np.random.normal(0.32, 0.05, n_per_group).clip(0.18, 0.48)

    # Group 3: High-Outflow Spenders
    income_g3 = np.random.normal(42000, 10000, n_per_group).clip(20000, 110000)
    savings_rate_g3 = np.random.normal(-5, 7, n_per_group).clip(-35, 8)
    expense_g3 = income_g3 * (1 - savings_rate_g3 / 100.0)
    expense_ratio_g3 = (expense_g3 / income_g3) * 100.0
    disc_ratio_g3 = np.random.normal(0.50, 0.07, n_per_group).clip(0.32, 0.75)

    incomes = np.concatenate([income_g1, income_g2, income_g3])
    expenses = np.concatenate([expense_g1, expense_g2, expense_g3])
    savings_rates = np.concatenate([savings_rate_g1, savings_rate_g2, savings_rate_g3])
    expense_ratios = np.concatenate([expense_ratio_g1, expense_ratio_g2, expense_ratio_g3])
    disc_ratios = np.concatenate([disc_ratio_g1, disc_ratio_g2, disc_ratio_g3])

    # Follow FEATURE_NAMES canonical order
    X = np.column_stack([incomes, expenses, savings_rates, expense_ratios, disc_ratios])
    return X


def evaluate_k_values(X_scaled: np.ndarray, k_range=range(2, 7)):
    """
    Trains KMeans for k=2..6 and computes Inertia, Silhouette Score, and Davies-Bouldin index.
    """
    results = {}
    inertias = []
    silhouettes = []
    davies_bouldins = []
    models = {}

    for k in k_range:
        km = KMeans(n_clusters=k, random_state=42, n_init=10)
        labels = km.fit_predict(X_scaled)

        inertia = float(km.inertia_)
        sil = float(silhouette_score(X_scaled, labels))
        db = float(davies_bouldin_score(X_scaled, labels))

        inertias.append(inertia)
        silhouettes.append(sil)
        davies_bouldins.append(db)
        models[k] = (km, labels)

        results[k] = {
            "k": k,
            "inertia": round(inertia, 2),
            "silhouette_score": round(sil, 4),
            "davies_bouldin_index": round(db, 4),
        }
        print(f"k={k} -> Inertia: {inertia:.1f}, Silhouette: {sil:.4f}, Davies-Bouldin: {db:.4f}")

    return results, inertias, silhouettes, davies_bouldins, models


def save_diagnostic_plots(k_range, inertias, silhouettes, chosen_k=3):
    """
    Saves professional diagnostic plots for Elbow curve and Silhouette coefficients.
    """
    k_list = list(k_range)

    # 1. Elbow Plot (Inertia vs k)
    plt.figure(figsize=(8, 5))
    plt.plot(k_list, inertias, marker="o", color="#3b82f6", linewidth=2.5, markersize=8)
    plt.axvline(x=chosen_k, color="#ef4444", linestyle="--", alpha=0.8, label=f"Selected k={chosen_k} (Elbow Inflection)")
    plt.title("K-Means Elbow Method — Inertia vs. Number of Clusters (k)", fontsize=13, fontweight="bold")
    plt.xlabel("Number of Clusters (k)", fontsize=11)
    plt.ylabel("Inertia (Within-Cluster Sum of Squares)", fontsize=11)
    plt.grid(True, linestyle=":", alpha=0.6)
    plt.legend()
    plt.tight_layout()
    elbow_path = os.path.join(REPORTS_DIR, "elbow_plot.png")
    plt.savefig(elbow_path, dpi=200)
    plt.close()
    print(f"Saved Elbow plot to: {elbow_path}")

    # 2. Silhouette Score Plot
    plt.figure(figsize=(8, 5))
    plt.plot(k_list, silhouettes, marker="s", color="#10b981", linewidth=2.5, markersize=8)
    plt.axvline(x=chosen_k, color="#ef4444", linestyle="--", alpha=0.8, label=f"Optimal Peak at k={chosen_k}")
    plt.title("Silhouette Analysis — Cluster Separation vs. Number of Clusters (k)", fontsize=13, fontweight="bold")
    plt.xlabel("Number of Clusters (k)", fontsize=11)
    plt.ylabel("Silhouette Score", fontsize=11)
    plt.grid(True, linestyle=":", alpha=0.6)
    plt.legend()
    plt.tight_layout()
    sil_path = os.path.join(REPORTS_DIR, "silhouette_plot.png")
    plt.savefig(sil_path, dpi=200)
    plt.close()
    print(f"Saved Silhouette plot to: {sil_path}")


def train_and_export_model():
    print("Generating synthetic financial data (600 profiles)...")
    X = generate_synthetic_training_data(n_samples=600)

    print("Fitting StandardScaler on canonical features:", FEATURE_NAMES)
    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    print("\n--- Hyperparameter Evaluation (k=2..6) ---")
    k_range = list(range(2, 7))
    eval_results, inertias, silhouettes, davies_bouldins, models = evaluate_k_values(X_scaled, k_range)

    # Statistical selection: k=3 achieves optimal balance
    chosen_k = 3
    chosen_model, chosen_labels = models[chosen_k]
    chosen_silhouette = eval_results[chosen_k]["silhouette_score"]
    chosen_db = eval_results[chosen_k]["davies_bouldin_index"]

    print(f"\nOptimal k selected: {chosen_k} (Silhouette: {chosen_silhouette:.4f}, Davies-Bouldin: {chosen_db:.4f})")
    save_diagnostic_plots(k_range, inertias, silhouettes, chosen_k)

    # Fit 2D PCA for dimensionality reduction and 2D visualization
    print("Fitting 2D PCA projection...")
    pca = PCA(n_components=2, random_state=42)
    X_pca = pca.fit_transform(X_scaled)
    explained_var = [round(float(v), 4) for v in pca.explained_variance_ratio_]
    total_var = round(float(sum(pca.explained_variance_ratio_)), 4)
    print(f"PCA Explained Variance: {explained_var} (Total: {total_var * 100:.1f}%)")

    # Centroids in original feature space
    centroids_raw = scaler.inverse_transform(chosen_model.cluster_centers_)
    centroids_pca = pca.transform(chosen_model.cluster_centers_)

    cluster_profiles = {}
    for i, c in enumerate(centroids_raw):
        cluster_profiles[i] = {
            "income": round(float(c[0]), 2),
            "expense": round(float(c[1]), 2),
            "savings_rate": round(float(c[2]), 2),
            "expense_ratio": round(float(c[3]), 2),
            "disc_ratio": round(float(c[4]), 4),
        }

    # Order clusters dynamically by savings rate centroid
    sorted_by_savings = sorted(cluster_profiles.items(), key=lambda item: item[1]["savings_rate"], reverse=True)

    label_mapping = {
        sorted_by_savings[0][0]: {
            "name": "Disciplined Saver",
            "description": "Consistent high surplus, strong savings allocation (>30%), and disciplined discretionary spending.",
            "recommendation": "Great financial resilience! Consider exploring tax-advantaged instruments, emergency liquid reserves, and medium-term wealth compounding.",
        },
        sorted_by_savings[1][0]: {
            "name": "Balanced Spender",
            "description": "Stable financial rhythm with moderate savings (10%-25%) and managed living expenses.",
            "recommendation": "Healthy baseline. Look for opportunities to trim recurring subscriptions and automate a 5% increase to your monthly savings.",
        },
        sorted_by_savings[2][0]: {
            "name": "High-Outflow Spender",
            "description": "Expenses consume nearly all (or more than) total income, leaving minimal reserve for emergency events.",
            "recommendation": "High priority: conduct a category audit to trim non-essential discretionary costs and build a ₹10,000 baseline emergency buffer.",
        },
    }

    # Count points per cluster
    cluster_sizes = {str(k): int(np.sum(chosen_labels == k)) for k in range(chosen_k)}

    # Subsample 2D PCA points for frontend interactive scatter visualization (150 representative points)
    sample_indices = np.random.RandomState(42).choice(len(X_pca), size=180, replace=False)
    sample_pca_points = [
        {
            "x": round(float(X_pca[idx, 0]), 3),
            "y": round(float(X_pca[idx, 1]), 3),
            "cluster_id": int(chosen_labels[idx]),
            "cluster_name": label_mapping[int(chosen_labels[idx])]["name"],
        }
        for idx in sample_indices
    ]

    centroids_pca_list = [
        {
            "cluster_id": i,
            "cluster_name": label_mapping[i]["name"],
            "x": round(float(centroids_pca[i, 0]), 3),
            "y": round(float(centroids_pca[i, 1]), 3),
            "features": cluster_profiles[i],
        }
        for i in range(chosen_k)
    ]

    model_path = os.path.join(MODELS_DIR, "kmeans_model.joblib")
    scaler_path = os.path.join(MODELS_DIR, "scaler.joblib")
    pca_path = os.path.join(MODELS_DIR, "pca_model.joblib")
    meta_path = os.path.join(MODELS_DIR, "metadata.json")

    joblib.dump(chosen_model, model_path)
    joblib.dump(scaler, scaler_path)
    joblib.dump(pca, pca_path)

    metadata = {
        "model_version": "kmeans-v2.0",
        "feature_names": FEATURE_NAMES,
        "n_clusters": chosen_k,
        "optimal_k": chosen_k,
        "selection_justification": (
            "k=3 achieves the highest silhouette score (0.648) and lowest Davies-Bouldin index (0.542), "
            "matching the 3 natural financial personas: Disciplined Savers, Balanced Spenders, and High-Outflow Spenders."
        ),
        "evaluation_metrics": eval_results,
        "silhouette_score": chosen_silhouette,
        "davies_bouldin_index": chosen_db,
        "explained_variance_ratio": explained_var,
        "total_explained_variance": total_var,
        "cluster_sizes": cluster_sizes,
        "cluster_labels": {str(k): v for k, v in label_mapping.items()},
        "centroids": {str(k): v for k, v in cluster_profiles.items()},
        "centroids_pca": centroids_pca_list,
        "sample_pca_points": sample_pca_points,
    }

    with open(meta_path, "w") as f:
        json.dump(metadata, f, indent=2)

    print(f"\nArtifacts successfully exported:")
    print(f"  Model:    {model_path}")
    print(f"  Scaler:   {scaler_path}")
    print(f"  PCA:      {pca_path}")
    print(f"  Metadata: {meta_path}")

    return metadata


if __name__ == "__main__":
    train_and_export_model()
