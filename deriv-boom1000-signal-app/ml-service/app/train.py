from __future__ import annotations

import argparse
from pathlib import Path

import joblib
import pandas as pd
from sklearn.calibration import CalibratedClassifierCV
from sklearn.metrics import classification_report, confusion_matrix, precision_score, recall_score, f1_score
from sklearn.preprocessing import LabelEncoder
from sklearn.utils.class_weight import compute_sample_weight
from xgboost import XGBClassifier

try:
    from app.features import build_features, make_labels
except ImportError:
    from features import build_features, make_labels

FEATURE_COLUMNS = [
    "ema_distance_20",
    "ema_distance_50",
    "ema_distance_200",
    "rsi14",
    "macd",
    "macd_signal",
    "macd_histogram",
    "body_size",
    "wick_ratio",
    "atr14",
    "volatility_regime",
    "return_1",
    "return_3",
    "return_6",
    "body_atr_ratio",
    "upper_wick_atr_ratio",
    "lower_wick_atr_ratio",
    "distance_to_recent_support",
    "distance_to_recent_resistance",
    "trend_direction",
]


def train(csv_path: str, model_path: str, horizon: int, atr_multiple: float) -> None:
    candles = pd.read_csv(csv_path)
    features = build_features(candles)
    labels = make_labels(features, horizon=horizon, atr_multiple=atr_multiple)
    usable = features.iloc[: len(labels)].copy()
    min_rows = 250
    if len(usable) < min_rows:
        raise ValueError(f"Need at least {min_rows} usable candles after feature generation; got {len(usable)}.")

    encoder = LabelEncoder()
    y = encoder.fit_transform(labels)
    x = usable[FEATURE_COLUMNS]
    split = int(len(x) * 0.7)
    calibration_split = int(len(x) * 0.85)
    x_train, y_train = x.iloc[:split], y[:split]
    x_cal, y_cal = x.iloc[split:calibration_split], y[split:calibration_split]
    x_test, y_test = x.iloc[calibration_split:], y[calibration_split:]

    base = XGBClassifier(
        n_estimators=300,
        max_depth=4,
        learning_rate=0.04,
        subsample=0.85,
        colsample_bytree=0.85,
        objective="multi:softprob",
        eval_metric="mlogloss",
        random_state=42,
    )
    train_weights = compute_sample_weight(class_weight="balanced", y=y_train)
    cal_weights = compute_sample_weight(class_weight="balanced", y=y_cal)
    base.fit(x_train, y_train, sample_weight=train_weights)
    model = CalibratedClassifierCV(base, method="isotonic", cv="prefit")
    model.fit(x_cal, y_cal, sample_weight=cal_weights)

    predictions = model.predict(x_test)
    print("Classes:", list(encoder.classes_))
    print("Label distribution:")
    print(labels.value_counts().to_string())
    print(classification_report(y_test, predictions, target_names=encoder.classes_, zero_division=0))
    print("Confusion matrix:")
    print(confusion_matrix(y_test, predictions))
    for label in ["BUY", "SELL", "NO_TRADE"]:
        if label in encoder.classes_:
            label_id = encoder.transform([label])[0]
            print(
                f"{label}: precision={precision_score(y_test, predictions, labels=[label_id], average='micro', zero_division=0):.4f} "
                f"recall={recall_score(y_test, predictions, labels=[label_id], average='micro', zero_division=0):.4f} "
                f"f1={f1_score(y_test, predictions, labels=[label_id], average='micro', zero_division=0):.4f}"
            )

    Path(model_path).parent.mkdir(parents=True, exist_ok=True)
    joblib.dump({"model": model, "features": FEATURE_COLUMNS, "label_encoder": encoder}, model_path)
    print(f"Saved model to {model_path}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--csv", required=True)
    parser.add_argument("--model", default="models/boom1000_xgb.joblib")
    parser.add_argument("--horizon", type=int, default=6)
    parser.add_argument("--atr-multiple", type=float, default=1.2)
    args = parser.parse_args()
    train(args.csv, args.model, args.horizon, args.atr_multiple)
