import { atr } from "../indicators/atr.js";
import { ema } from "../indicators/ema.js";
import { macd } from "../indicators/macd.js";
import { rsi } from "../indicators/rsi.js";
import { detectDemandSupplyZones } from "../structure/demandSupply.js";
import { buildSupportResistanceZones } from "../structure/supportResistance.js";
import { detectStructureTrend, detectSwings } from "../structure/swings.js";
import { detectTrendlines } from "../structure/trendlines.js";
import type { Candle, IndicatorSnapshot, MarketState, PriceZone, Timeframe, TrendState } from "../types/market.js";
import type { Bias, ConfidenceLevel, EntryDecision, ModelVote, RecommendedAction, TradingSignal } from "../types/signal.js";
import { candlePattern } from "./riskManager.js";

const DISCLAIMER =
  "Signal-only analysis. This is not financial advice. Probabilities are weighted confluence/model estimates, not guarantees. Version 1 is paper-trading/read-only and must not auto-place real-money trades.";

const WEIGHTS = {
  bias12h: 15,
  trend4h: 25,
  structure30m: 20,
  zone: 15,
  supportResistance: 10,
  trendline: 5,
  momentum: 10
};

export class SignalEngine {
  analyze(symbol: string, candlesByTimeframe: Partial<Record<Timeframe, Candle[]>>, model?: ModelVote): { marketState: MarketState; signal: TradingSignal } {
    const tf12 = candlesByTimeframe["12h"] ?? [];
    const tf4 = candlesByTimeframe["4h"] ?? [];
    const tf30 = candlesByTimeframe["30m"] ?? [];
    const price = tf30.at(-1)?.close ?? tf4.at(-1)?.close ?? tf12.at(-1)?.close ?? 0;

    const { indicators, trends } = this.computeIndicatorsAndTrends(candlesByTimeframe);
    const bias12h = toBias(trends["12h"]);
    const bias4h = toBias(trends["4h"]);
    const atr4h = indicators["4h"]?.atr14 ?? Math.max(price * 0.001, 1);
    const atr30m = indicators["30m"]?.atr14 ?? atr4h;

    const swings4h = detectSwings(tf4);
    const supportResistance = buildSupportResistanceZones(tf4, swings4h, atr4h * 0.45);
    const demandSupply = detectDemandSupplyZones(tf4, atr4h, trends["4h"] ?? "ranging");
    const trendlines = detectTrendlines(tf4, swings4h);
    const zones = [...supportResistance, ...demandSupply];
    const nearestSupport = nearest(price, supportResistance.filter((z) => z.type === "support" && !z.broken))?.high;
    const nearestResistance = nearest(price, supportResistance.filter((z) => z.type === "resistance" && !z.broken))?.low;
    const nearestDemand = nearest(price, demandSupply.filter((z) => z.type === "demand" && !z.broken));
    const nearestSupply = nearest(price, demandSupply.filter((z) => z.type === "supply" && !z.broken));

    const bullish = this.scoreSide("bullish", price, tf30, bias12h, bias4h, indicators["30m"], zones, trendlines);
    const bearish = this.scoreSide("bearish", price, tf30, bias12h, bias4h, indicators["30m"], zones, trendlines);
    const ruleBuyProbability = Math.round(bullish.total);
    const ruleSellProbability = Math.round(bearish.total);
    let buyProbability = blendDisplayedProbability(ruleBuyProbability, model?.buy_probability, model?.no_trade_probability);
    let sellProbability = blendDisplayedProbability(ruleSellProbability, model?.sell_probability, model?.no_trade_probability);
    const pulse = livePricePulse(candlesByTimeframe["5m"] ?? [], tf30, atr30m);
    buyProbability = clampProbability(buyProbability + Math.max(0, pulse));
    sellProbability = clampProbability(sellProbability + Math.max(0, -pulse));
    const closeScores = Math.abs(buyProbability - sellProbability) < 10;

    let action: RecommendedAction = "wait";
    if (!closeScores && buyProbability >= 60 && ruleBuyProbability >= 45 && buyProbability > sellProbability) action = "buy";
    if (!closeScores && sellProbability >= 60 && ruleSellProbability >= 45 && sellProbability > buyProbability) action = "sell";

    const modelDisagrees =
      model &&
      action !== "wait" &&
      model.final_model_vote !== action &&
      model.model_confidence >= 55;
    if (model && action !== "wait" && model.final_model_vote === action && model.model_confidence >= 55) {
      if (action === "buy") buyProbability = Math.min(100, buyProbability + Math.min(10, Math.round((model.buy_probability - 50) / 3)));
      if (action === "sell") sellProbability = Math.min(100, sellProbability + Math.min(10, Math.round((model.sell_probability - 50) / 3)));
    }
    if (modelDisagrees) {
      action = "wait";
      buyProbability = Math.min(buyProbability, 55);
      sellProbability = Math.min(sellProbability, 55);
    }

    const entryDecision: EntryDecision = action === "buy" ? "buy" : action === "sell" ? "sell" : "no_trade";
    const bestProbability = Math.max(buyProbability, sellProbability);
    const confidence = confidenceLevel(bestProbability, action);
    const invalidationLevel = action === "buy" ? invalidationForBuy(price, nearestDemand, nearestSupport, atr30m) : action === "sell" ? invalidationForSell(price, nearestSupply, nearestResistance, atr30m) : undefined;

    const signal: TradingSignal = {
      symbol,
      higher_timeframe_bias_12h: bias12h,
      main_bias_4h: bias4h,
      entry_timeframe_30m: entryDecision,
      buy_probability: buyProbability,
      sell_probability: sellProbability,
      confidence_level: confidence,
      recommended_action: action,
      suggested_trade_window: tradeWindow(action, tf30, bullish.reasons, bearish.reasons),
      entry_reason: action === "buy" ? bullish.reasons : action === "sell" ? bearish.reasons : noTradeReasons(buyProbability, sellProbability, bias12h, bias4h),
      invalid_if: invalidationLevel ? [`${action.toUpperCase()} thesis invalid below/above ${invalidationLevel.toFixed(2)} depending on direction`, "30M confirmation fails or price rejects away from the selected zone"] : ["No trade until price reaches a valid zone or confirms breakout/retest"],
      nearest_support: nearestSupport,
      nearest_resistance: nearestResistance,
      nearest_demand_zone: nearestDemand,
      nearest_supply_zone: nearestSupply,
      risk_notes: [
        "Paper-trading mode only in v1; no live execution endpoints are implemented.",
        "Default is WAIT unless 12H/4H/30M confluence is strong.",
        "Use ATR-based invalidation and validate with backtesting before live use."
      ],
      timeframe: "30m",
      invalidation_level: invalidationLevel,
      score_breakdown: {
        bullish: bullish.breakdown,
        bearish: bearish.breakdown,
        bullish_total: ruleBuyProbability,
        bearish_total: ruleSellProbability
      },
      model,
      disclaimer: DISCLAIMER,
      paper_trading_only: true,
      createdAt: Date.now()
    };

    return {
      marketState: {
        symbol,
        lastPrice: price,
        candles: candlesByTimeframe,
        indicators,
        trend: trends,
        supportResistance,
        demandSupply,
        trendlines,
        updatedAt: Date.now()
      },
      signal
    };
  }

  private computeIndicatorsAndTrends(candlesByTimeframe: Partial<Record<Timeframe, Candle[]>>) {
    const indicators: Partial<Record<Timeframe, IndicatorSnapshot>> = {};
    const trends: Partial<Record<Timeframe, TrendState>> = {};
    for (const [timeframe, candles] of Object.entries(candlesByTimeframe) as Array<[Timeframe, Candle[]]>) {
      const closes = candles.map((c) => c.close);
      const ema50 = ema(closes, 50).at(-1);
      const ema200 = ema(closes, 200).at(-1);
      const ema50Prev = ema(closes, 50).at(-6);
      const rsi14 = rsi(closes, 14).at(-1);
      const macdPoint = macd(closes).at(-1);
      const atr14 = atr(candles, 14).at(-1);
      indicators[timeframe] = { ema20: ema(closes, 20).at(-1), ema50, ema200, rsi14, macd: macdPoint, atr14 };
      const structureTrend = detectStructureTrend(detectSwings(candles));
      const lastClose = closes.at(-1);
      const slopeUp = ema50 !== undefined && ema50Prev !== undefined && ema50 > ema50Prev;
      const slopeDown = ema50 !== undefined && ema50Prev !== undefined && ema50 < ema50Prev;
      trends[timeframe] = lastClose && ema50 && ema200
        ? lastClose > ema50 && ema50 > ema200 && slopeUp ? "bullish" : lastClose < ema50 && ema50 < ema200 && slopeDown ? "bearish" : structureTrend
        : structureTrend;
    }
    return { indicators, trends };
  }

  private scoreSide(
    side: "bullish" | "bearish",
    price: number,
    entryCandles: Candle[],
    bias12h: Bias,
    bias4h: Bias,
    entryIndicators: IndicatorSnapshot | undefined,
    zones: PriceZone[],
    trendlines: ReturnType<typeof detectTrendlines>
  ) {
    const breakdown: Record<string, number> = {};
    const reasons: string[] = [];
    const isBull = side === "bullish";
    const desiredBias = isBull ? "bullish" : "bearish";
    const pattern = candlePattern(entryCandles);
    const nearZone = nearestZone(price, zones, isBull ? ["demand"] : ["supply"]);
    const nearSr = nearestZone(price, zones, isBull ? ["support"] : ["resistance"]);
    const activeTrendline = trendlines.find((line) => !line.broken && line.touches >= 3);

    if (bias12h === desiredBias) add("12H bias aligned", WEIGHTS.bias12h);
    if (bias4h === desiredBias) add("4H trend aligned", WEIGHTS.trend4h);
    if (entryStructureAligned(isBull, entryCandles, entryIndicators)) add("30M structure aligned", WEIGHTS.structure30m);
    if (nearZone) add(`Near ${nearZone.type} zone`, WEIGHTS.zone * Math.min(1, nearZone.score / 100));
    if (nearSr) add(`Support/resistance confirms ${side} setup`, WEIGHTS.supportResistance * Math.min(1, nearSr.score / 100));
    if (activeTrendline) add("Valid trendline has at least 3 touches", WEIGHTS.trendline);
    if (momentumAligned(isBull, entryIndicators, pattern)) add("30M momentum and candle strength confirm", WEIGHTS.momentum);

    return { total: Math.min(100, Object.values(breakdown).reduce((sum, value) => sum + value, 0)), breakdown, reasons };

    function add(reason: string, points: number) {
      const rounded = Math.round(points);
      breakdown[reason] = rounded;
      reasons.push(reason);
    }
  }
}

function toBias(trend?: TrendState): Bias {
  if (trend === "bullish" || trend === "bearish") return trend;
  return "neutral";
}

function nearest(price: number, zones: PriceZone[]): PriceZone | undefined {
  return zones.sort((a, b) => Math.abs(mid(a) - price) - Math.abs(mid(b) - price))[0];
}

function nearestZone(price: number, zones: PriceZone[], types: PriceZone["type"][]): PriceZone | undefined {
  return zones
    .filter((z) => types.includes(z.type) && !z.broken)
    .filter((z) => price >= z.low - Math.abs(price) * 0.003 && price <= z.high + Math.abs(price) * 0.003)
    .sort((a, b) => b.score - a.score)[0];
}

function mid(zone: PriceZone): number {
  return (zone.low + zone.high) / 2;
}

function entryStructureAligned(isBull: boolean, candles: Candle[], indicators?: IndicatorSnapshot): boolean {
  const close = candles.at(-1)?.close;
  if (!close || !indicators?.ema50) return false;
  return isBull ? close > indicators.ema50 : close < indicators.ema50;
}

function momentumAligned(isBull: boolean, indicators: IndicatorSnapshot | undefined, pattern: string): boolean {
  if (!indicators) return false;
  const rsiOk = isBull ? (indicators.rsi14 ?? 50) >= 45 && (indicators.rsi14 ?? 50) <= 75 : (indicators.rsi14 ?? 50) <= 55 && (indicators.rsi14 ?? 50) >= 25;
  const macdOk = isBull ? (indicators.macd?.histogram ?? 0) >= 0 : (indicators.macd?.histogram ?? 0) <= 0;
  const candleOk = isBull ? ["bullish_rejection", "bullish_engulfing", "breakout"].includes(pattern) : ["bearish_rejection", "bearish_engulfing", "breakout"].includes(pattern);
  return rsiOk && macdOk && candleOk;
}

function confidenceLevel(probability: number, action: RecommendedAction): ConfidenceLevel {
  if (action === "wait" || probability < 70) return "low";
  if (probability < 80) return "medium";
  return "high";
}

function blendDisplayedProbability(ruleProbability: number, modelProbability?: number, noTradeProbability?: number): number {
  if (modelProbability === undefined) return Math.round(ruleProbability);
  const noTradeDrag = Math.max(0, (noTradeProbability ?? 0) - 50) * 0.15;
  const blended = ruleProbability * 0.55 + modelProbability * 0.45 - noTradeDrag;
  return clampProbability(blended);
}

function livePricePulse(fiveMinute: Candle[], thirtyMinute: Candle[], atrValue: number): number {
  const last5 = fiveMinute.at(-1);
  const previous5 = fiveMinute.at(-2);
  const current30 = thirtyMinute.at(-1);
  if (!last5 || !current30 || !Number.isFinite(atrValue) || atrValue <= 0) return 0;
  const fiveMinuteMove = previous5 ? (last5.close - previous5.close) / atrValue : 0;
  const currentBody = (current30.close - current30.open) / atrValue;
  const pulse = fiveMinuteMove * 12 + currentBody * 4;
  return Math.max(-8, Math.min(8, pulse));
}

function clampProbability(value: number): number {
  return Math.max(0, Math.min(100, Math.round(value * 100) / 100));
}

function tradeWindow(action: RecommendedAction, candles: Candle[], buyReasons: string[], sellReasons: string[]): string {
  if (action === "wait") return "No trade: wait for price to reach a zone or confirm breakout/retest";
  const reasons = action === "buy" ? buyReasons : sellReasons;
  const current = candles.at(-1);
  if (current && Math.abs(current.close - current.open) > (current.high - current.low) * 0.65 && reasons.length >= 5) return "Immediate: current 30-minute candle or next candle";
  if (reasons.length >= 4) return "Short window: next 30-90 minutes";
  return "Medium window: next 2-4 hours";
}

function noTradeReasons(buyProbability: number, sellProbability: number, bias12h: Bias, bias4h: Bias): string[] {
  const reasons = ["Confluence is below the 60% action threshold or directional scores are too close"];
  if (bias12h !== bias4h || bias12h === "neutral") reasons.push("12H and 4H bias are not cleanly aligned");
  reasons.push(`Bullish score ${buyProbability}%, bearish score ${sellProbability}%`);
  return reasons;
}

function invalidationForBuy(price: number, zone?: PriceZone, support?: number, atrValue = 1): number {
  return (zone?.low ?? support ?? price - atrValue) - atrValue * 0.5;
}

function invalidationForSell(price: number, zone?: PriceZone, resistance?: number, atrValue = 1): number {
  return (zone?.high ?? resistance ?? price + atrValue) + atrValue * 0.5;
}
