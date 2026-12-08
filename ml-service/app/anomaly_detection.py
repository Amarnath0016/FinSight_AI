"""
FinSight AI — Anomaly Detection Module
Detects anomalous transactions using IsolationForest (>= 30 transactions)
or Z-Score / IQR statistical fallbacks (< 30 transactions).
Features per transaction:
  1. amount
  2. z-score within category
  3. amount / monthly category average (ratio to typical spend)
  4. day of week
  5. merchant frequency
"""

from datetime import datetime
from typing import List, Dict, Any, Tuple
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import StandardScaler

DAYS_OF_WEEK = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]


def parse_date_to_day_of_week(date_str: str) -> int:
    """Extracts day of week (0=Mon, 6=Sun) from YYYY-MM-DD string."""
    try:
        clean = str(date_str).strip()[:10]
        return datetime.strptime(clean, "%Y-%m-%d").weekday()
    except Exception:
        return 0


def extract_features_and_stats(transactions: List[Dict[str, Any]]) -> Tuple[np.ndarray, List[Dict[str, Any]]]:
    """
    Extracts 5 engineered features per transaction:
      1. amount
      2. z-score within category
      3. ratio of amount to typical category spending
      4. day of week (0-6)
      5. merchant frequency (normalized)
    """
    n = len(transactions)
    if n == 0:
        return np.empty((0, 5)), []

    # 1. Group amounts by category and track merchant/title recurrence
    cat_amounts = {}
    merchant_counts = {}
    merchant_amounts = {}
    title_amounts = {}
    total_tx = n

    for tx in transactions:
        amount = float(tx.get("amount", 0.0))
        cat = str(tx.get("category", "Uncategorized")).strip().title()
        if not cat:
            cat = "Uncategorized"
        cat_amounts.setdefault(cat, []).append(amount)

        merchant = str(tx.get("merchant") or tx.get("title") or "Unknown").strip().lower()
        merchant_counts[merchant] = merchant_counts.get(merchant, 0) + 1
        if merchant and merchant != "unknown":
            merchant_amounts.setdefault(merchant, []).append(amount)

        title = str(tx.get("title") or "").strip().lower()
        if title:
            title_amounts.setdefault(title, []).append(amount)

    # Compute category statistics: mean, std, median
    cat_stats = {}
    all_amounts = [float(tx.get("amount", 0.0)) for tx in transactions]
    global_mean = float(np.mean(all_amounts)) if all_amounts else 0.0
    global_std = float(np.std(all_amounts)) if len(all_amounts) > 1 else 1.0
    if global_std == 0:
        global_std = 1.0

    for cat, amounts in cat_amounts.items():
        arr = np.array(amounts, dtype=np.float64)
        c_mean = float(np.mean(arr))
        c_std = float(np.std(arr)) if len(arr) > 1 else 0.0
        c_median = float(np.median(arr))
        # IQR calculation
        q25, q75 = np.percentile(arr, [25, 75])
        iqr = float(q75 - q25)
        cat_stats[cat] = {
            "mean": c_mean,
            "std": c_std,
            "median": c_median,
            "q25": float(q25),
            "q75": float(q75),
            "iqr": iqr,
            "count": len(arr),
        }

    # Extract features for each transaction
    feature_matrix = []
    meta_list = []

    for tx in transactions:
        amount = float(tx.get("amount", 0.0))
        cat = str(tx.get("category", "Uncategorized")).strip().title() or "Uncategorized"
        stats = cat_stats.get(cat, {
            "mean": global_mean,
            "std": global_std,
            "median": global_mean,
            "q25": global_mean,
            "q75": global_mean,
            "iqr": global_std,
            "count": 1,
        })

        # Z-score within category (only fall back to global_std when category has a single item)
        if stats["std"] > 0:
            z_cat = (amount - stats["mean"]) / stats["std"]
        elif stats["count"] <= 1 and global_std > 0:
            z_cat = (amount - global_mean) / global_std
        else:
            z_cat = 0.0

        # Typical category spend (prefer median to avoid outlier skew, fallback to mean)
        typical_cat_spend = stats["median"] if stats["median"] > 0 else (stats["mean"] if stats["mean"] > 0 else 1.0)
        cat_ratio = amount / max(1.0, typical_cat_spend)

        # Day of week
        date_str = str(tx.get("date", ""))
        day_of_week = parse_date_to_day_of_week(date_str)

        # Merchant frequency & recurring fixed-amount detection (e.g. rent, EMI, fixed bills)
        merchant = str(tx.get("merchant") or tx.get("title") or "Unknown").strip().lower()
        m_count = merchant_counts.get(merchant, 1)
        m_freq = m_count / float(total_tx)

        tol = max(1.0, 0.02 * amount)
        same_merchant_matches = sum(
            1 for a in merchant_amounts.get(merchant, []) if abs(a - amount) <= tol
        )
        title = str(tx.get("title") or "").strip().lower()
        same_title_matches = sum(
            1 for a in title_amounts.get(title, []) if abs(a - amount) <= tol
        )
        is_recurring_fixed = same_merchant_matches >= 3 or same_title_matches >= 3

        feature_matrix.append([
            amount,
            float(z_cat),
            float(cat_ratio),
            float(day_of_week),
            float(m_freq),
        ])

        meta_list.append({
            "category": cat,
            "amount": amount,
            "date": date_str,
            "day_name": DAYS_OF_WEEK[day_of_week],
            "day_of_week": day_of_week,
            "z_cat": z_cat,
            "cat_ratio": cat_ratio,
            "typical_cat_spend": typical_cat_spend,
            "cat_stats": stats,
            "merchant": merchant,
            "merchant_count": m_count,
            "merchant_freq": m_freq,
            "is_recurring_fixed": is_recurring_fixed,
        })

    return np.array(feature_matrix, dtype=np.float64), meta_list


def generate_human_reason(meta: Dict[str, Any], is_anomaly: bool, score: float) -> str:
    """Produces a clean, human-readable reason describing why an anomaly was flagged."""
    if not is_anomaly:
        return "Normal spending behavior consistent with historical baseline"

    cat = meta["category"]
    amount = meta["amount"]
    ratio = meta["cat_ratio"]
    z = meta["z_cat"]
    day_name = meta["day_name"]

    if ratio >= 2.0:
        return f"Amount (₹{amount:,.0f}) is {ratio:.1f}x your usual {cat} spending"
    elif z >= 2.5:
        return f"Unusually high amount for {cat} (Z-score: {z:.1f}σ above category average)"
    elif meta.get("merchant_freq", 1.0) <= 0.05 and amount > meta["typical_cat_spend"] * 1.5:
        merchant_name = meta["merchant"].title() if meta["merchant"] != "unknown" else "new merchant"
        return f"Unusual payment of ₹{amount:,.0f} to {merchant_name} on {day_name}"
    else:
        return f"Unusual expenditure of ₹{amount:,.0f} deviating from your typical {cat} pattern"


def detect_anomalies_isolation_forest(
    transactions: List[Dict[str, Any]],
    contamination: float = 0.06,
    random_state: int = 42,
) -> List[Dict[str, Any]]:
    """Runs IsolationForest on 5 engineered features for users with >= 30 transactions."""
    X, meta_list = extract_features_and_stats(transactions)
    n = len(transactions)

    scaler = StandardScaler()
    X_scaled = scaler.fit_transform(X)

    # Fit IsolationForest
    iso = IsolationForest(
        n_estimators=100,
        contamination=contamination,
        random_state=random_state,
        n_jobs=-1,
    )
    predictions = iso.fit_predict(X_scaled)  # -1 = anomaly, 1 = normal
    dec_func = iso.decision_function(X_scaled)  # Negative = anomaly, Positive = inlier

    # Statistical confirmation gate + recurring fixed-amount exclusion.
    # contamination acts as an upper bound on IsolationForest-driven flags while
    # hard statistical rules (cat_ratio >= 3.5 or z_cat >= 3.0) always flag.
    max_if_flags = max(1, int(np.ceil(float(contamination) * n)))
    hard_flagged = set()
    if_candidates = []

    for i in range(n):
        meta = meta_list[i]
        if meta["is_recurring_fixed"]:
            continue

        df_val = float(dec_func[i])
        pred_val = int(predictions[i])
        hard_rule = meta["cat_ratio"] >= 3.5 or meta["z_cat"] >= 3.0

        if hard_rule:
            hard_flagged.add(i)
            continue

        supporting_signal = (
            meta["cat_ratio"] >= 2.0
            or meta["z_cat"] >= 2.5
            or (
                meta["merchant_count"] <= 2
                and meta["merchant_freq"] <= 0.05
                and meta["cat_ratio"] > 1.5
            )
        )
        if (df_val < 0 or pred_val == -1) and supporting_signal:
            if_candidates.append((df_val, i))

    if_candidates.sort(key=lambda pair: pair[0])
    remaining_budget = max(0, max_if_flags - len(hard_flagged))
    flagged_indices = set(hard_flagged) | {
        idx for _, idx in if_candidates[:remaining_budget]
    }

    results = []
    for i in range(n):
        tx = transactions[i]
        meta = meta_list[i]
        df_val = float(dec_func[i])

        # Convert decision function to 0-100 anomaly score
        if i in flagged_indices:
            is_anomaly = True
            # Map negative dec_func to 65 - 99
            score = 65.0 + np.clip(-df_val * 120.0, 0.0, 34.0)
            # Boost score for extreme multipliers
            if meta["cat_ratio"] >= 4.0:
                score = min(99.0, score + 8.0)
        else:
            is_anomaly = False
            # Map non-anomalies to 5 - 58
            score = np.clip(50.0 - df_val * 110.0, 5.0, 58.0)

        score = round(float(score), 1)
        reason = generate_human_reason(meta, is_anomaly, score)

        tx_id = str(tx.get("id") or tx.get("_id") or tx.get("transaction_id") or f"tx_{i}")
        results.append({
            "id": tx_id,
            "amount": meta["amount"],
            "category": meta["category"],
            "date": meta["date"],
            "merchant": str(tx.get("merchant") or tx.get("title") or ""),
            "title": str(tx.get("title") or ""),
            "is_anomaly": is_anomaly,
            "anomaly_score": score,
            "reason": reason,
            "features": {
                "amount": meta["amount"],
                "zscore_category": round(float(meta["z_cat"]), 2),
                "ratio_to_category_mean": round(float(meta["cat_ratio"]), 2),
                "day_of_week": int(meta["day_of_week"]),
                "merchant_frequency": round(float(meta["merchant_freq"]), 3),
            },
        })

    return results


def detect_anomalies_zscore_iqr(transactions: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Statistical fallback using Z-Score and IQR for users with < 30 transactions."""
    X, meta_list = extract_features_and_stats(transactions)
    n = len(transactions)

    results = []
    for i in range(n):
        tx = transactions[i]
        meta = meta_list[i]
        amount = meta["amount"]
        stats = meta["cat_stats"]
        z = meta["z_cat"]
        ratio = meta["cat_ratio"]

        # Check IQR fence if category has at least 3 items, else use global
        upper_fence = stats["q75"] + 2.0 * stats["iqr"] if stats["iqr"] > 0 else (stats["mean"] + 2.5 * stats["std"])

        # Flag anomaly if amount crosses upper fence, high z-score, or extreme category ratio
        # Never flag recurring fixed-amount obligations (rent, EMI, fixed bills)
        is_anomaly = False
        if not meta["is_recurring_fixed"] and (
            (amount > upper_fence and amount > stats["mean"] * 1.6)
            or z >= 2.5
            or (ratio >= 3.5 and amount >= 1000)
        ):
            is_anomaly = True
            # Score 65 - 99
            score = 65.0 + min(34.0, max(0.0, (z - 2.0) * 10.0 + (ratio - 2.0) * 4.0))
        else:
            # Score 5 - 55
            score = max(5.0, min(55.0, 15.0 + max(0.0, z) * 12.0 + min(2.0, ratio) * 10.0))

        score = round(float(score), 1)
        reason = generate_human_reason(meta, is_anomaly, score)

        tx_id = str(tx.get("id") or tx.get("_id") or tx.get("transaction_id") or f"tx_{i}")
        results.append({
            "id": tx_id,
            "amount": amount,
            "category": meta["category"],
            "date": meta["date"],
            "merchant": str(tx.get("merchant") or tx.get("title") or ""),
            "title": str(tx.get("title") or ""),
            "is_anomaly": is_anomaly,
            "anomaly_score": score,
            "reason": reason,
            "features": {
                "amount": amount,
                "zscore_category": round(float(z), 2),
                "ratio_to_category_mean": round(float(ratio), 2),
                "day_of_week": int(meta["day_of_week"]),
                "merchant_frequency": round(float(meta["merchant_freq"]), 3),
            },
        })

    return results


def run_anomaly_detection(
    transactions: List[Dict[str, Any]],
    contamination: float = 0.06,
) -> Dict[str, Any]:
    """
    Main orchestration function.
    Chooses IsolationForest if >= 30 transactions, else Z-Score / IQR.
    """
    n = len(transactions)
    if n == 0:
        return {
            "success": True,
            "method": "Empty",
            "total_analyzed": 0,
            "anomalies_detected": 0,
            "flagged_transactions": [],
            "all_transactions": [],
        }

    if n >= 30:
        method = "IsolationForest"
        results = detect_anomalies_isolation_forest(transactions, contamination=contamination)
    else:
        method = "ZScore/IQR"
        results = detect_anomalies_zscore_iqr(transactions)

    flagged = [item for item in results if item["is_anomaly"]]

    return {
        "success": True,
        "method": method,
        "total_analyzed": n,
        "anomalies_detected": len(flagged),
        "flagged_transactions": flagged,
        "all_transactions": results,
    }
