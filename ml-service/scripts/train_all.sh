#!/usr/bin/env bash
set -e

# Resolve directories
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ML_ROOT="$(cd "$SCRIPT_DIR/.." && pwd)"

# Ensure virtual environment is used if present
if [ -d "$ML_ROOT/.venv" ]; then
  PYTHON="$ML_ROOT/.venv/bin/python3"
else
  PYTHON="python3"
fi

export PYTHONPATH="$ML_ROOT"

echo "============================================================"
echo "FinSight AI — Retraining ML Models & Regenerating Reports"
echo "============================================================"

echo ""
echo "--> 1. Retraining Customer Segmentation (K-Means & PCA)..."
"$PYTHON" -m app.train_segmentation

echo ""
echo "--> 2. Retraining Financial Risk Classifier (LogReg & Tree)..."
"$PYTHON" -m app.risk_classifier

echo ""
echo "--> 3. Running Forecasting Backtest & Report Generation..."
"$PYTHON" -m app.forecasting

echo ""
echo "--> 4. Retraining Transaction Categorizer (TF-IDF + LogReg)..."
"$PYTHON" -m app.categorizer

echo ""
echo "============================================================"
echo "✔ All models retrained and reports written to ml-service/reports/"
echo "============================================================"
