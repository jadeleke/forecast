import type { Candle, SwingPoint, TrendState } from "../types/market.js";

export function detectSwings(candles: Candle[], window = 2): SwingPoint[] {
  const swings: SwingPoint[] = [];
  for (let i = window; i < candles.length - window; i += 1) {
    const current = candles[i];
    const neighbors = candles.slice(i - window, i + window + 1);
    const isHigh = neighbors.every((candle) => current.high >= candle.high);
    const isLow = neighbors.every((candle) => current.low <= candle.low);
    if (isHigh) {
      swings.push({ timestamp: current.timestamp, price: current.high, type: "high", strength: scoreSwing(current.high, neighbors, "high") });
    }
    if (isLow) {
      swings.push({ timestamp: current.timestamp, price: current.low, type: "low", strength: scoreSwing(current.low, neighbors, "low") });
    }
  }
  return swings;
}

export function detectStructureTrend(swings: SwingPoint[]): TrendState {
  const highs = swings.filter((s) => s.type === "high").slice(-3);
  const lows = swings.filter((s) => s.type === "low").slice(-3);
  if (highs.length < 2 || lows.length < 2) return "ranging";
  const higherHighs = highs.every((point, i, arr) => i === 0 || point.price > arr[i - 1].price);
  const higherLows = lows.every((point, i, arr) => i === 0 || point.price > arr[i - 1].price);
  const lowerHighs = highs.every((point, i, arr) => i === 0 || point.price < arr[i - 1].price);
  const lowerLows = lows.every((point, i, arr) => i === 0 || point.price < arr[i - 1].price);
  if (higherHighs && higherLows) return "bullish";
  if (lowerHighs && lowerLows) return "bearish";
  return "ranging";
}

function scoreSwing(price: number, candles: Candle[], type: "high" | "low"): number {
  const opposite = type === "high" ? Math.min(...candles.map((c) => c.low)) : Math.max(...candles.map((c) => c.high));
  return Math.abs(price - opposite);
}
