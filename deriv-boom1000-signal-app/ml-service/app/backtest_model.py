from __future__ import annotations

import argparse
import joblib
import pandas as pd
from sklearn.metrics import classification_report

from features import build_features, make_labels
from train import FEATURE_COLUMNS


def walk_forward(csv_path: str, model_path: str, window: int = 500) -> None:
    candles = pd.read_csv(csv_path)
    features = build_features(candles)
    labels = make_labels(features)
    bundle = joblib.load(model_path)
    model = bundle["model"]
    reports = []
    for start in range(window, len(features) - window, window):
        x_test = features[FEATURE_COLUMNS].iloc[start : start + window]
        y_test = labels.iloc[start : start + window]
        predictions = model.predict(x_test)
        reports.append(classification_report(y_test, predictions, zero_division=0))
    print("\n--- WALK FORWARD REPORTS ---\n")
    print("\n".join(reports))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", required=True)
    parser.add_argument("--model", default="models/boom1000_rf.joblib")
    args = parser.parse_args()
    walk_forward(args.csv, args.model)
