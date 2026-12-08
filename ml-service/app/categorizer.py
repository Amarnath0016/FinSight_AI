"""
FinSight AI — Transaction Categorizer Module (TF-IDF Char N-Grams + LogisticRegression)
Generates/loads the seed dataset (ml-service/data/category_seed.csv),
trains the text classifier, saves model artifacts, and serves predictions.
"""

import csv
import json
import os
import random
import re
from typing import Any, Dict, List, Optional, Tuple

import joblib
import numpy as np
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, f1_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA_DIR = os.path.join(BASE_DIR, "data")
MODELS_DIR = os.path.join(BASE_DIR, "models")

SEED_CSV_PATH = os.path.join(DATA_DIR, "category_seed.csv")
CATEGORIZER_MODEL_PATH = os.path.join(MODELS_DIR, "categorizer_model.joblib")
CATEGORIZER_META_PATH = os.path.join(MODELS_DIR, "categorizer_metadata.json")

CONFIDENCE_THRESHOLD = 0.60

CATEGORY_TEMPLATES: Dict[str, List[str]] = {
    "Food": [
        "SWIGGY", "ZOMATO", "CAFE COFFEE DAY", "STARBUCKS INDIA", "DOMINOS PIZZA",
        "PIZZA HUT", "KFC INDIA", "MCDONALDS", "BURGER KING", "CHAAYOS",
        "HALDIRAMS", "BARBEQUE NATION", "DARSHINI TIFFIN", "UDUPI RESTAURANT",
        "PARADISE BIRYANI", "BEHROUZ BIRYANI", "FAASOS", "BASKIN ROBBINS",
        "SUBWAY INDIA", "THEOBROMA BAKERY", "BLUE TOKAI COFFEE", "THIRD WAVE COFFEE",
        "PUNJABI DHABA", "FOOD COURT", "RESTAURANT DINING", "LUNCH ORDER",
    ],
    "Groceries": [
        "BIGBASKET", "BLINKIT", "ZEPTO", "D-MART", "DMART READY",
        "SWIGGY INSTAMART", "JIOMART GROCERIES", "RELIANCE FRESH", "MORE SUPERMARKET",
        "NATURES BASKET", "SPENCERS RETAIL", "STAR BAZAAR", "LOCAL KIRANA STORE",
        "FRESH VEGETABLES", "MOTHER DAIRY MILK", "AMUL DAIRY", "GROCERY MART",
        "SUPERMARKET PROVISIONS", "RATIONAL GROCERIES", "FRUIT AND VEG",
    ],
    "Transportation": [
        "UBER INDIA", "OLA CABS", "RAPIDO BIKE", "NAMMA YATRI", "IRCTC RAIL",
        "DMRC METRO", "BENGALURU METRO", "MUMBAI METRO", "HPCL PETROL PUMP",
        "BPCL FUEL STATION", "IOCL INDIAN OIL", "SHELL PETROL", "FASTAG RECHARGE",
        "NHAI TOLL", "REDBUS TICKET", "INDIGO AIRLINES", "AIR INDIA",
        "VISTARA FLIGHT", "AUTO RICKSHAW", "CAB RIDE", "PARKING CHARGES",
        "PETROL BUNK", "DIESEL FUEL",
    ],
    "Entertainment": [
        "NETFLIX INDIA", "SPOTIFY INDIA", "HOTSTAR DISNEY", "AMAZON PRIME VIDEO",
        "YOUTUBE PREMIUM", "PVR CINEMAS", "INOX MOVIES", "BOOKMYSHOW",
        "SONYLIV SUBSCRIPTION", "ZEE5 PREMIUM", "JIOCINEMA", "APPLE MUSIC",
        "PLAYSTATION NETWORK", "STEAM GAMES", "CONCERT TICKETS", "MOVIE TICKET",
        "MULTIPLEX CINEMA", "OTT STREAMING",
    ],
    "Utilities": [
        "JIO PREPAID RECHARGE", "AIRTEL BROADBAND", "AIRTEL POSTPAID", "VI VODAFONE",
        "BSNL FIBER", "BSES RAJDHANI POWER", "TATA POWER", "BESCOM POWER BILL",
        "MSEDCL POWER BILL", "ADANI POWER", "ACT FIBERNET", "HATHWAY BROADBAND",
        "IGL PIPED GAS", "MAHANAGAR GAS", "INDANE LPG GAS", "HP GAS CYLINDER",
        "MUNICIPAL WATER BILL", "TATA PLAY DTH", "ELECTRICITY BILL", "WIFI BILL",
    ],
    "Housing": [
        "LANDLORD RENT", "HOUSE RENT PAYMENT", "FLAT RENT", "MONTHLY RENT",
        "APARTMENT MAINTENANCE", "SOCIETY MAINTENANCE", "NOBROKER RENT", "MYGATE SOCIETY",
        "APNACOMPLEX MAINTENANCE", "PG ACCOMMODATION RENT", "HOSTEL RENT",
        "HOUSING SOCIETY DUES", "TENANT RENT TRANSFER", "HOME RENT",
    ],
    "Shopping": [
        "AMAZON PAY INDIA", "AMAZON SHOPPING", "FLIPKART", "MYNTRA DESIGNS",
        "AJIO FASHION", "NYKAA BEAUTY", "MEESHO", "TATACLIQ",
        "CROMA ELECTRONICS", "RELIANCE DIGITAL", "IKEA INDIA", "DECATHLON SPORTS",
        "ZARA INDIA", "H AND M RETAIL", "UNIQLO", "LENSKART",
        "WESTSIDE APPAREL", "PANTALOONS", "ONLINE SHOPPING", "FOOTWEAR STORE",
    ],
    "Healthcare": [
        "APOLLO PHARMACY", "1MG MEDICINES", "PHARMEASY", "NETMEDS",
        "MEDPLUS PHARMACY", "CULT FIT MEMBERSHIP", "CULTFIT GYM", "GOLDS GYM",
        "FORTIS HOSPITAL", "MAX HEALTHCARE", "MANIPAL HOSPITAL", "APOLLO CLINIC",
        "DR LAL PATHLABS", "THYROCARE DIAGNOSTICS", "DENTAL CLINIC", "EYE HOSPITAL",
        "MEDICAL STORE", "DOCTOR CONSULTATION", "FITNESS CENTER", "PHARMACY BILL",
    ],
    "Loans": [
        "HDFC HOME LOAN EMI", "SBI HOME LOAN EMI", "ICICI CAR LOAN EMI",
        "BAJAJ FINSERV PERSONAL LOAN EMI", "AXIS BANK LOAN EMI", "KOTAK LOAN REPAYMENT",
        "EDUCATION LOAN EMI", "TWO WHEELER LOAN EMI", "CREDIT CARD PAYMENT",
        "HDFC CREDIT CARD BILL", "SBI CARD PAYMENT", "ICICI CREDIT CARD REPAYMENT",
        "MORTGAGE EMI", "FINANCE LOAN INSTALLMENT", "EMI DEBIT",
    ],
    "Travel": [
        "MAKEMYTRIP", "GOIBIBO", "CLEARTRIP", "YATRA TRAVEL",
        "AIRBNB STAY", "OYO ROOMS", "TAJ HOTEL", "MARRIOTT HOTEL",
        "LEMON TREE HOTELS", "RESORT BOOKING", "HOLIDAY PACKAGE", "HOTEL STAY",
        "EASEMYTRIP", "IXIGO BOOKING",
    ],
    "Education": [
        "SCHOOL TUITION FEE", "COLLEGE SEMESTER FEE", "UNIVERSITY FEE", "COURSERA",
        "UDEMY COURSE", "BYJUS LEARNING", "UNACADEMY", "UPGRAD PROGRAM",
        "ALLEN CAREER", "EXAM REGISTRATION FEE", "CROSSWORD BOOKS", "BOOKSTORE",
        "COACHING INSTITUTE FEE", "ONLINE COURSE",
    ],
    "Insurance": [
        "LIC PREMIUM", "HDFC LIFE INSURANCE", "ICICI PRUDENTIAL", "SBI LIFE INSURANCE",
        "MAX LIFE INSURANCE", "POLICYBAZAAR", "ACKO GENERAL INSURANCE", "STAR HEALTH INSURANCE",
        "TATA AIA LIFE", "BAJAJ ALLIANZ INSURANCE", "MOTOR INSURANCE", "TERM INSURANCE",
        "HEALTH INSURANCE PREMIUM",
    ],
    "Cash": [
        "ATM WDL HDFC BANK", "ATM WDL SBI", "ATM WDL ICICI BANK",
        "ATM WDL AXIS BANK", "ATM WITHDRAWAL", "CASH WITHDRAWAL ATM",
        "ATM CASH DISPENSE", "SELF CASH WDL", "NFS ATM WDL",
    ],
    "Investments": [
        "SIP ZERODHA COIN MUTUAL FUND", "ZERODHA BROKING", "GROWW MUTUAL FUND",
        "UPSTOX SECURITIES", "KUVERA SIP", "ANGEL ONE DEMAT", "SMALLCASE INVEST",
        "PPF CONTRIBUTION", "NPS PENSION", "ELSS TAX SAVER FUND",
        "NIFTY INDEX ETF", "MUTUAL FUND PURCHASE", "SYSTEMATIC INVESTMENT PLAN",
    ],
    "Salary": [
        "INFOSYS LIMITED SALARY", "SALARY CREDIT TCS LTD", "WIPRO PAYROLL SALARY",
        "ACCENTURE SALARY CREDIT", "MONTHLY SALARY CREDIT", "EMPLOYER PAYROLL",
        "HCL TECH SALARY", "COGNIZANT SALARY", "GOOGLE INDIA SALARY",
        "INTERNSHIP STIPEND", "SALARY NEFT CREDIT", "NET SALARY PAYOUT",
    ],
    "Freelance": [
        "FREELANCE CLIENT PAYMENT", "CONSULTING INVOICE", "FREELANCE PROJECT",
        "DESIGN CONSULTANCY FEE", "UPWORK PAYOUT", "FIVERR PAYOUT",
        "CONTRACTOR HONORARIUM", "ADVISORY RETAINER", "INVOICE SETTLEMENT",
        "INDEPENDENT CONSULTING",
    ],
    "Interest": [
        "INT.PD SAVINGS ACCOUNT", "INTEREST CREDITED", "SAVINGS BANK INTEREST",
        "FD INTEREST PAYOUT", "QUARTERLY INTEREST PAID", "RD INTEREST CREDIT",
        "SB INTEREST CREDIT", "TERM DEPOSIT INTEREST",
    ],
}

UPI_HANDLES = ["ybl", "okhdfc", "okicici", "okaxis", "oksbi", "paytm", "ibl", "axl"]
CITIES = ["BANGALORE", "MUMBAI", "DELHI", "HYDERABAD", "PUNE", "CHENNAI", "NOIDA", "KANPUR"]
BANKS = ["HDFC", "ICICI", "SBI", "AXIS", "KOTAK"]


def _format_synthetic_narration(rng: random.Random, category: str, base: str, idx: int) -> str:
    clean_slug = re.sub(r"[^a-z0-9]", "", base.lower())[:14] or "merchant"
    ref_num = str(rng.randint(1000000000, 9999999999))
    card_mask = f"{rng.randint(4000, 5999)}XXXXXX{rng.randint(1000, 9999)}"
    city = rng.choice(CITIES)
    handle = rng.choice(UPI_HANDLES)
    bank_code = f"{rng.choice(BANKS)}{rng.randint(100000, 999999)}"

    if category == "Salary":
        patterns = [
            f"NEFT CR-{bank_code}-{base} OCT",
            f"SALARY CREDIT {base}",
            f"IMPS-SAL-{base}-{ref_num}",
            f"ACH C- {base} PAYROLL",
        ]
        return rng.choice(patterns)

    if category == "Freelance":
        patterns = [
            f"NEFT CR-{base}-INV {rng.randint(100, 999)}",
            f"IMPS-{base}-{ref_num}",
            f"NEFT CR-{bank_code}-{base}",
        ]
        return rng.choice(patterns)

    if category == "Interest":
        patterns = [
            f"INT.PD:01-0{rng.randint(1,7)}-2026 TO 30-0{rng.randint(8,9)}-2026",
            f"{base}",
            f"CR {base} Q{rng.randint(1,4)}",
        ]
        return rng.choice(patterns)

    if category == "Cash":
        patterns = [
            f"{base} {city}",
            f"ATM WDL-{rng.choice(BANKS)} BANK ATM {city}",
            f"NFS/{base}/{ref_num}/{city}",
        ]
        return rng.choice(patterns)

    if category in ("Loans", "Investments"):
        patterns = [
            f"ACH D- {base}-{rng.randint(100000, 9999999)}",
            f"NACH-DR-{base}-{ref_num}",
            f"UPI-{base}-{clean_slug}@{handle}-UPI",
            f"{base}",
        ]
        return rng.choice(patterns)

    patterns = [
        f"UPI-{base}-{clean_slug}@{handle}-{ref_num}-UPI",
        f"UPI-{base}-{clean_slug}@{handle}-UPI",
        f"POS {card_mask} {base} {city}",
        f"IMPS-{base}-{ref_num}",
        f"BILLPAY {base}",
        f"{base} ORDER",
        f"{base}",
    ]
    return rng.choice(patterns)


def generate_seed_dataset(output_path: str = SEED_CSV_PATH, min_rows: int = 750, seed: int = 42) -> str:
    """
    Generates a balanced synthetic Indian-bank narration dataset and writes it to CSV.
    """
    os.makedirs(os.path.dirname(output_path), exist_ok=True)
    rng = random.Random(seed)

    rows: List[Tuple[str, str]] = []
    categories = list(CATEGORY_TEMPLATES.keys())
    per_cat = max(45, (min_rows + len(categories) - 1) // len(categories))

    for cat in categories:
        bases = CATEGORY_TEMPLATES[cat]
        for i in range(per_cat):
            base = bases[i % len(bases)]
            narration = _format_synthetic_narration(rng, cat, base, i)
            rows.append((narration, cat))

    rng.shuffle(rows)

    with open(output_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.writer(f)
        writer.writerow(["narration", "category"])
        writer.writerows(rows)

    print(f"Generated {len(rows)} seed rows across {len(categories)} categories at {output_path}")
    return output_path


def normalize_narration_text(text: str) -> str:
    """Normalizes bank narration text for TF-IDF feature extraction."""
    cleaned = str(text or "").lower()
    # Strip masked card numbers and long pure-digit reference numbers
    cleaned = re.sub(r"\b\d{2,6}[x*]{4,}\d{2,6}\b", " ", cleaned)
    cleaned = re.sub(r"\b\d{6,}\b", " ", cleaned)
    # Strip UPI handles and generic payment channel prefixes that dilute merchant signal
    cleaned = re.sub(r"\b[\w.]+@[\w.]+\b", " ", cleaned)
    cleaned = re.sub(r"\b(?:upi|neft|imps|rtgs|pos|ach|billpay|nach|phonepe|gpay|paytm)\b", " ", cleaned)
    # Remove punctuation/separators while keeping alphanumeric tokens
    cleaned = re.sub(r"[-_/@.:]+", " ", cleaned)
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned


def train_categorizer(
    seed_csv_path: str = SEED_CSV_PATH,
    random_state: int = 42,
) -> Dict[str, Any]:
    """
    Trains TF-IDF (char n-grams) + LogisticRegression on category_seed.csv
    and saves model + metadata artifacts into ml-service/models/.
    """
    if not os.path.exists(seed_csv_path):
        generate_seed_dataset(seed_csv_path)

    texts: List[str] = []
    labels: List[str] = []

    with open(seed_csv_path, "r", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            raw = (row.get("narration") or "").strip()
            cat = (row.get("category") or "").strip()
            if raw and cat:
                texts.append(normalize_narration_text(raw))
                labels.append(cat)

    X_train, X_test, y_train, y_test = train_test_split(
        texts, labels, test_size=0.20, stratify=labels, random_state=random_state
    )

    pipeline = Pipeline(
        [
            (
                "tfidf",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    min_df=2,
                    sublinear_tf=True,
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    max_iter=1000,
                    C=8.0,
                    random_state=random_state,
                ),
            ),
        ]
    )

    pipeline.fit(X_train, y_train)
    y_pred = pipeline.predict(X_test)
    acc = round(float(accuracy_score(y_test, y_pred)), 4)
    macro_f1 = round(float(f1_score(y_test, y_pred, average="macro")), 4)

    # Refit on full seed dataset for production artifact
    pipeline.fit(texts, labels)

    os.makedirs(MODELS_DIR, exist_ok=True)
    classes = sorted(list(set(labels)))
    metadata = {
        "model_version": "categorizer-v1.0",
        "architecture": "TF-IDF (char_wb 3-5) + LogisticRegression",
        "confidence_threshold": CONFIDENCE_THRESHOLD,
        "num_samples": len(texts),
        "classes": classes,
        "eval_accuracy": acc,
        "eval_f1_macro": macro_f1,
    }

    joblib.dump(pipeline, CATEGORIZER_MODEL_PATH)
    with open(CATEGORIZER_META_PATH, "w", encoding="utf-8") as f:
        json.dump(metadata, f, indent=2)

    print(
        f"Trained categorizer on {len(texts)} samples | Holdout Acc={acc} F1={macro_f1} | Saved to {CATEGORIZER_MODEL_PATH}"
    )
    return metadata


def _build_input_text(item: Dict[str, Any]) -> str:
    parts = [
        item.get("narration") or "",
        item.get("text") or "",
        item.get("merchant") or "",
        item.get("title") or "",
    ]
    joined = " ".join(p.strip() for p in parts if p and str(p).strip())
    return normalize_narration_text(joined)


def predict_categories(
    items: List[Dict[str, Any]],
    model: Optional[Any] = None,
    metadata: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    """
    Predicts transaction categories with confidence scores.
    Predictions with confidence < CONFIDENCE_THRESHOLD (0.60) return "Uncategorized".
    """
    if model is None and os.path.exists(CATEGORIZER_MODEL_PATH):
        model = joblib.load(CATEGORIZER_MODEL_PATH)
    if metadata is None and os.path.exists(CATEGORIZER_META_PATH):
        with open(CATEGORIZER_META_PATH, "r", encoding="utf-8") as f:
            metadata = json.load(f)

    if model is None:
        raise RuntimeError("Categorizer model artifact missing. Run app/categorizer.py first.")

    threshold = float((metadata or {}).get("confidence_threshold", CONFIDENCE_THRESHOLD))
    model_version = (metadata or {}).get("model_version", "categorizer-v1.0")

    if not items:
        return {
            "success": True,
            "category": "Uncategorized",
            "confidence": 0.0,
            "model_version": model_version,
            "predictions": [],
        }

    normalized_texts = [_build_input_text(it) for it in items]
    tfidf = model.named_steps["tfidf"]
    clf = model.named_steps["clf"]

    vectors = tfidf.transform(normalized_texts)
    probs_matrix = clf.predict_proba(vectors)
    classes = clf.classes_

    predictions = []
    for i, text in enumerate(normalized_texts):
        row_nnz = vectors[i].nnz
        if not text or len(re.sub(r"[^a-z]", "", text)) < 2 or row_nnz == 0:
            predictions.append(
                {
                    "category": "Uncategorized",
                    "confidence": 0.0,
                    "raw_predicted_category": "Uncategorized",
                }
            )
            continue

        row_probs = probs_matrix[i]
        best_idx = int(np.argmax(row_probs))
        best_prob = round(float(row_probs[best_idx]), 4)
        raw_cat = str(classes[best_idx])

        final_cat = raw_cat if best_prob >= threshold else "Uncategorized"
        predictions.append(
            {
                "category": final_cat,
                "confidence": best_prob,
                "raw_predicted_category": raw_cat,
            }
        )

    return {
        "success": True,
        "category": predictions[0]["category"],
        "confidence": predictions[0]["confidence"],
        "model_version": model_version,
        "predictions": predictions,
    }


if __name__ == "__main__":
    generate_seed_dataset()
    train_categorizer()
