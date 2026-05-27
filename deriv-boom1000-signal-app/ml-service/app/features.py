from __future__ import annotations

import pandas as pd


def build_features(candles: pd.DataFrame) -> pd.DataFrame:
    df = candles.copy()
    df = df.sort_values("timestamp").reset_index(drop=True) if "timestamp" in df.columns else df.reset_index(drop=True)
    df["ema20"] = df["close"].ewm(span=20, adjust=False).mean()
    df["ema50"] = df["close"].ewm(span=50, adjust=False).mean()
    df["ema200"] = df["close"].ewm(span=200, adjust=False).mean()
    df["ema_distance_20"] = (df["close"] - df["ema20"]) / df["close"]
    df["ema_distance_50"] = (df["close"] - df["ema50"]) / df["close"]
    df["ema_distance_200"] = (df["close"] - df["ema200"]) / df["close"]
    delta = df["close"].diff()
    gain = delta.clip(lower=0).rolling(14).mean()
    loss = -delta.clip(upper=0).rolling(14).mean()
    rs = gain / loss.replace(0, 1e-9)
    df["rsi14"] = 100 - (100 / (1 + rs))
    ema12 = df["close"].ewm(span=12, adjust=False).mean()
    ema26 = df["close"].ewm(span=26, adjust=False).mean()
    df["macd"] = ema12 - ema26
    df["macd_signal"] = df["macd"].ewm(span=9, adjust=False).mean()
    df["macd_histogram"] = df["macd"] - df["macd_signal"]
    df["body_size"] = (df["close"] - df["open"]).abs()
    df["wick_ratio"] = ((df["high"] - df[["open", "close"]].max(axis=1)) + (df[["open", "close"]].min(axis=1) - df["low"])) / df["body_size"].replace(0, 1e-9)
    df["atr14"] = true_range(df).rolling(14).mean()
    df["volatility_regime"] = df["atr14"] / df["close"]
    df["return_1"] = df["close"].pct_change(1)
    df["return_3"] = df["close"].pct_change(3)
    df["return_6"] = df["close"].pct_change(6)
    df["body_atr_ratio"] = df["body_size"] / df["atr14"].replace(0, 1e-9)
    df["upper_wick"] = df["high"] - df[["open", "close"]].max(axis=1)
    df["lower_wick"] = df[["open", "close"]].min(axis=1) - df["low"]
    df["upper_wick_atr_ratio"] = df["upper_wick"] / df["atr14"].replace(0, 1e-9)
    df["lower_wick_atr_ratio"] = df["lower_wick"] / df["atr14"].replace(0, 1e-9)
    rolling_high = df["high"].rolling(20).max()
    rolling_low = df["low"].rolling(20).min()
    df["distance_to_recent_resistance"] = (rolling_high - df["close"]) / df["atr14"].replace(0, 1e-9)
    df["distance_to_recent_support"] = (df["close"] - rolling_low) / df["atr14"].replace(0, 1e-9)
    df["trend_direction"] = 0
    df.loc[(df["close"] > df["ema50"]) & (df["ema50"] > df["ema200"]), "trend_direction"] = 1
    df.loc[(df["close"] < df["ema50"]) & (df["ema50"] < df["ema200"]), "trend_direction"] = -1
    return df.dropna().reset_index(drop=True)


def make_labels(features: pd.DataFrame, horizon: int = 6, atr_multiple: float = 1.2, invalidation_multiple: float = 0.8) -> pd.Series:
    labels = []
    for i, row in features.iterrows():
        future = features.iloc[i + 1 : i + 1 + horizon]
        if future.empty:
            labels.append("NO_TRADE")
            continue
        up_threshold = row["close"] + row["atr14"] * atr_multiple
        down_threshold = row["close"] - row["atr14"] * atr_multiple
        buy_invalidation = row["close"] - row["atr14"] * invalidation_multiple
        sell_invalidation = row["close"] + row["atr14"] * invalidation_multiple
        first_up = future.index[future["high"] >= up_threshold].min()
        first_down = future.index[future["low"] <= down_threshold].min()
        first_buy_invalid = future.index[future["low"] <= buy_invalidation].min()
        first_sell_invalid = future.index[future["high"] >= sell_invalidation].min()
        if pd.notna(first_up) and (pd.isna(first_buy_invalid) or first_up < first_buy_invalid):
            labels.append("BUY")
        elif pd.notna(first_down) and (pd.isna(first_sell_invalid) or first_down < first_sell_invalid):
            labels.append("SELL")
        else:
            labels.append("NO_TRADE")
    return pd.Series(labels, name="label")


def true_range(df: pd.DataFrame) -> pd.Series:
    previous_close = df["close"].shift(1)
    return pd.concat(
        [(df["high"] - df["low"]), (df["high"] - previous_close).abs(), (df["low"] - previous_close).abs()],
        axis=1,
    ).max(axis=1)
