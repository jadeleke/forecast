from __future__ import annotations

import os
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from fastapi import FastAPI
from pydantic import BaseModel

try:
    from app.features import build_features
except ImportError:
    from features import build_features

MODEL_PATH = Path(os.getenv("ML_MODEL_PATH", "models/boom1000_xgb.joblib"))
HF_FORECAST_MODEL = os.getenv("HF_FORECAST_MODEL", "amazon/chronos-2")
HF_FORECAST_PROVIDER = os.getenv("HF_FORECAST_PROVIDER", "fallback")
app = FastAPI(title="BOOM1000 ML Confirmation Service")


class Candle(BaseModel):
    open: float
    high: float
    low: float
    close: float


class PredictRequest(BaseModel):
    candles: list[Candle]


class ForecastRequest(BaseModel):
    timeframe: str = "30m"
    prediction_length: int = 3
    candles: list[Candle]


@app.post("/predict")
def predict(request: PredictRequest) -> dict[str, Any]:
    if not MODEL_PATH.exists():
        return {
            "buy_probability": 0,
            "sell_probability": 0,
            "no_trade_probability": 100,
            "final_model_vote": "no_trade",
            "model_confidence": 100,
            "message": "No trained model found; defaulted to no_trade.",
        }
    bundle = joblib.load(MODEL_PATH)
    features = build_features(pd.DataFrame([c.model_dump() for c in request.candles]))
    row = features[bundle["features"]].tail(1)
    raw_probabilities = bundle["model"].predict_proba(row)[0]
    if "label_encoder" in bundle:
        classes = bundle["label_encoder"].inverse_transform(list(range(len(raw_probabilities))))
    else:
        classes = bundle["model"].classes_
    probabilities = dict(zip(classes, raw_probabilities))
    buy = round(probabilities.get("BUY", 0) * 100, 2)
    sell = round(probabilities.get("SELL", 0) * 100, 2)
    no_trade = round(probabilities.get("NO_TRADE", 0) * 100, 2)
    vote = max({"buy": buy, "sell": sell, "no_trade": no_trade}.items(), key=lambda item: item[1])
    if vote[0] != "no_trade" and vote[1] < float(os.getenv("TRAINED_MODEL_MIN_CONFIDENCE", "60")):
        vote = ("no_trade", max(no_trade, 100 - vote[1]))
    return {
        "buy_probability": buy,
        "sell_probability": sell,
        "no_trade_probability": no_trade,
        "final_model_vote": vote[0],
        "model_confidence": vote[1],
    }


@app.post("/forecast")
def forecast(request: ForecastRequest) -> dict[str, Any]:
    candles = pd.DataFrame([c.model_dump() for c in request.candles])
    if len(candles) < 30:
        return no_trade_response("Not enough candles for ML forecast.")

    trained = trained_strategy_model_forecast(candles)
    if trained is not None:
        return trained

    if HF_FORECAST_PROVIDER.lower() == "chronos2":
        try:
            return chronos2_forecast(candles, request.prediction_length)
        except Exception as exc:
            fallback = fallback_forecast(candles, request.prediction_length)
            fallback["provider"] = "fallback_after_chronos2_error"
            fallback["message"] = f"Chronos-2 unavailable or failed locally: {exc}"
            return fallback

    return fallback_forecast(candles, request.prediction_length)


def trained_strategy_model_forecast(candles: pd.DataFrame) -> dict[str, Any] | None:
    if not MODEL_PATH.exists():
        return None
    bundle = joblib.load(MODEL_PATH)
    features = build_features(candles)
    if features.empty:
        return no_trade_response("Not enough candles after feature generation.")
    row = features[bundle["features"]].tail(1)
    probabilities_raw = bundle["model"].predict_proba(row)[0]
    if "label_encoder" in bundle:
        classes = bundle["label_encoder"].inverse_transform(list(range(len(probabilities_raw))))
    else:
        classes = bundle["model"].classes_
    probabilities = dict(zip(classes, probabilities_raw))
    buy = round(float(probabilities.get("BUY", 0)) * 100, 2)
    sell = round(float(probabilities.get("SELL", 0)) * 100, 2)
    no_trade = round(float(probabilities.get("NO_TRADE", 0)) * 100, 2)
    vote = max({"buy": buy, "sell": sell, "no_trade": no_trade}.items(), key=lambda item: item[1])
    return {
        "provider": "trained_strategy_model",
        "model": str(MODEL_PATH),
        "buy_probability": buy,
        "sell_probability": sell,
        "no_trade_probability": no_trade,
        "final_model_vote": vote[0],
        "model_confidence": vote[1],
        "message": "XGBoost model trained on BOOM1000 strategy labels.",
    }


def chronos2_forecast(candles: pd.DataFrame, prediction_length: int) -> dict[str, Any]:
    from chronos import Chronos2Pipeline

    pipeline = Chronos2Pipeline.from_pretrained(HF_FORECAST_MODEL, device_map=os.getenv("HF_DEVICE_MAP", "cpu"))
    context_df = pd.DataFrame(
        {
            "id": ["BOOM1000"] * len(candles),
            "timestamp": pd.date_range("2020-01-01", periods=len(candles), freq="30min"),
            "target": candles["close"].astype(float).tolist(),
        }
    )
    pred_df = pipeline.predict_df(
        context_df,
        prediction_length=prediction_length,
        quantile_levels=[0.1, 0.5, 0.9],
        id_column="id",
        timestamp_column="timestamp",
        target="target",
    )
    median = float(pred_df["0.5"].iloc[-1] if "0.5" in pred_df.columns else pred_df.iloc[-1].select_dtypes("number").median())
    return probabilities_from_forecast(candles, median, provider="chronos2", message=f"Forecast from {HF_FORECAST_MODEL}.")


def fallback_forecast(candles: pd.DataFrame, prediction_length: int) -> dict[str, Any]:
    close = candles["close"].astype(float)
    returns = close.pct_change().dropna()
    recent_drift = returns.tail(10).mean() if not returns.empty else 0
    volatility = returns.tail(30).std() if len(returns) >= 30 else returns.std() if not returns.empty else 0
    projected = float(close.iloc[-1] * (1 + recent_drift * prediction_length))
    response = probabilities_from_forecast(candles, projected, provider="statistical_fallback", message="Chronos-2 not enabled; using deterministic drift/volatility fallback.")
    response["volatility_estimate"] = float(0 if np.isnan(volatility) else volatility)
    return response


def probabilities_from_forecast(candles: pd.DataFrame, forecast_close: float, provider: str, message: str) -> dict[str, Any]:
    last_close = float(candles["close"].iloc[-1])
    atr = approximate_atr(candles)
    move = forecast_close - last_close
    normalized = abs(move) / max(atr, 1e-9)
    directional_confidence = min(25, normalized * 25)
    if move > 0:
        buy = 50 + directional_confidence
        sell = max(0, 50 - directional_confidence)
    elif move < 0:
        sell = 50 + directional_confidence
        buy = max(0, 50 - directional_confidence)
    else:
        buy = sell = 45
    no_trade = max(0, 100 - max(buy, sell))
    scores = {"buy": buy, "sell": sell, "no_trade": no_trade}
    vote = max(scores.items(), key=lambda item: item[1])
    return {
        "provider": provider,
        "model": HF_FORECAST_MODEL if provider == "chronos2" else "deterministic_drift_volatility",
        "forecast_close": round(forecast_close, 5),
        "last_close": round(last_close, 5),
        "buy_probability": round(buy, 2),
        "sell_probability": round(sell, 2),
        "no_trade_probability": round(no_trade, 2),
        "final_model_vote": vote[0],
        "model_confidence": round(vote[1], 2),
        "message": message,
    }


def approximate_atr(candles: pd.DataFrame) -> float:
    high = candles["high"].astype(float)
    low = candles["low"].astype(float)
    close = candles["close"].astype(float)
    previous_close = close.shift(1)
    true_range = pd.concat([(high - low), (high - previous_close).abs(), (low - previous_close).abs()], axis=1).max(axis=1)
    return float(true_range.tail(14).mean())


def no_trade_response(message: str) -> dict[str, Any]:
    return {
        "provider": "none",
        "model": HF_FORECAST_MODEL,
        "buy_probability": 0,
        "sell_probability": 0,
        "no_trade_probability": 100,
        "final_model_vote": "no_trade",
        "model_confidence": 100,
        "message": message,
    }
