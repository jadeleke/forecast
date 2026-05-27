import type { Candle } from "../types/market.js";

export function atr(candles: Candle[], period = 14): Array<number | undefined> {
  const trueRanges = candles.map((candle, i) => {
    if (i === 0) return candle.high - candle.low;
    const previousClose = candles[i - 1].close;
    return Math.max(candle.high - candle.low, Math.abs(candle.high - previousClose), Math.abs(candle.low - previousClose));
  });
  const out: Array<number | undefined> = Array(candles.length).fill(undefined);
  if (candles.length < period) return out;
  let previous = trueRanges.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
  out[period - 1] = previous;
  for (let i = period; i < trueRanges.length; i += 1) {
    previous = (previous * (period - 1) + trueRanges[i]) / period;
    out[i] = previous;
  }
  return out;
}
