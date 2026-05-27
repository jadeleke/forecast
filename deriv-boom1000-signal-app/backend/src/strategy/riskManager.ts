import { config } from "../config.js";
import type { Candle, PriceZone } from "../types/market.js";

type LegacySignalAction = "BUY" | "SELL" | "WAIT";
interface LegacySignalRiskPlan {
  entryZone: { low: number; high: number };
  stopLoss?: number;
  takeProfit?: number;
  riskReward?: number;
  maxRiskPerTradePercent: number;
}

export function buildRiskPlan(
  action: LegacySignalAction,
  price: number,
  atrValue: number,
  zones: PriceZone[]
): LegacySignalRiskPlan {
  const buffer = Math.max(atrValue * config.risk.atrStopBuffer, price * 0.0002);
  const entryZone = { low: price - buffer * 0.2, high: price + buffer * 0.2 };
  if (action === "WAIT") {
    return { entryZone, maxRiskPerTradePercent: config.risk.maxRiskPerTradePercent };
  }

  const supportLike = zones.filter((z) => ["support", "demand"].includes(z.type) && !z.broken).sort(byDistance(price));
  const resistanceLike = zones.filter((z) => ["resistance", "supply"].includes(z.type) && !z.broken).sort(byDistance(price));

  const stopLoss = action === "BUY"
    ? (supportLike[0]?.low ?? price - atrValue) - buffer
    : (resistanceLike[0]?.high ?? price + atrValue) + buffer;

  const candidateTarget = action === "BUY"
    ? resistanceLike.find((z) => z.high > price)?.low
    : supportLike.find((z) => z.low < price)?.high;

  const rawRisk = Math.abs(price - stopLoss);
  const minimumTarget = action === "BUY" ? price + rawRisk * config.risk.minRiskReward : price - rawRisk * config.risk.minRiskReward;
  const takeProfit = candidateTarget
    ? action === "BUY" ? Math.max(candidateTarget, minimumTarget) : Math.min(candidateTarget, minimumTarget)
    : minimumTarget;
  const reward = Math.abs(takeProfit - price);

  return {
    entryZone,
    stopLoss,
    takeProfit,
    riskReward: rawRisk === 0 ? 0 : Number((reward / rawRisk).toFixed(2)),
    maxRiskPerTradePercent: config.risk.maxRiskPerTradePercent
  };
}

export function candlePattern(candles: Candle[]): "bullish_rejection" | "bearish_rejection" | "bullish_engulfing" | "bearish_engulfing" | "breakout" | "none" {
  const current = candles.at(-1);
  const previous = candles.at(-2);
  if (!current) return "none";
  const body = Math.abs(current.close - current.open);
  const upperWick = current.high - Math.max(current.open, current.close);
  const lowerWick = Math.min(current.open, current.close) - current.low;
  if (lowerWick > body * 1.8 && current.close > current.open) return "bullish_rejection";
  if (upperWick > body * 1.8 && current.close < current.open) return "bearish_rejection";
  if (previous && current.close > previous.high && body > (previous.high - previous.low) * 0.6) return "breakout";
  if (previous && current.close > current.open && current.close > previous.open && current.open < previous.close) return "bullish_engulfing";
  if (previous && current.close < current.open && current.close < previous.open && current.open > previous.close) return "bearish_engulfing";
  return "none";
}

function byDistance(price: number) {
  return (a: PriceZone, b: PriceZone) => Math.abs(mid(a) - price) - Math.abs(mid(b) - price);
}

function mid(zone: PriceZone): number {
  return (zone.low + zone.high) / 2;
}
