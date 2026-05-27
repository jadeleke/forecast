import { CandleAggregator } from "../data/candleAggregator.js";
import type { Candle, Tick, Timeframe } from "../types/market.js";
import { SignalEngine } from "../strategy/signalEngine.js";
import { computeBacktestMetrics, type BacktestMetrics, type BacktestTrade } from "./metrics.js";

export interface BacktestResult {
  metrics: BacktestMetrics;
  trades: BacktestTrade[];
}

export class BacktestEngine {
  constructor(private signalEngine = new SignalEngine()) {}

  runFromTicks(symbol: string, ticks: Tick[], timeframes: Timeframe[] = ["5m", "15m", "30m", "4h", "12h"]): BacktestResult {
    const aggregator = new CandleAggregator();
    const candles: Partial<Record<Timeframe, Candle[]>> = {};
    const trades: BacktestTrade[] = [];
    let noTradeCount = 0;

    for (const tick of ticks) {
      for (const candle of aggregator.update(tick, timeframes)) {
        const list = candles[candle.timeframe] ?? [];
        const last = list.at(-1);
        if (last?.timestamp === candle.timestamp) list[list.length - 1] = candle;
        else list.push(candle);
        candles[candle.timeframe] = list.slice(-300);
      }
      if ((candles["30m"]?.length ?? 0) < 60) continue;
      const { signal } = this.signalEngine.analyze(symbol, candles);
      if (signal.recommended_action === "wait" || !signal.invalidation_level) {
        noTradeCount += 1;
        continue;
      }
      const risk = Math.abs(tick.quote - signal.invalidation_level);
      const target = signal.recommended_action === "buy" ? tick.quote + risk * 1.5 : tick.quote - risk * 1.5;
      const result = simulateTrade(signal.recommended_action, tick.quote, signal.invalidation_level, target, ticks, tick.epoch, 4 * 60);
      if (result) {
        trades.push({ ...result, timeframe: signal.timeframe, confidenceLevel: signal.confidence_level });
      }
    }

    return { metrics: computeBacktestMetrics(trades, noTradeCount), trades };
  }

  runFromCandles(symbol: string, sourceCandles: Partial<Record<Timeframe, Candle[]>>): BacktestResult {
    const thirtyMinute = sourceCandles["30m"] ?? [];
    const trades: BacktestTrade[] = [];
    let noTradeCount = 0;

    for (let index = 80; index < thirtyMinute.length - 8; index += 1) {
      const currentTime = thirtyMinute[index].timestamp;
      const candles: Partial<Record<Timeframe, Candle[]>> = {
        "30m": thirtyMinute.slice(Math.max(0, index - 300), index + 1),
        "4h": (sourceCandles["4h"] ?? []).filter((c) => c.timestamp <= currentTime).slice(-300),
        "12h": (sourceCandles["12h"] ?? []).filter((c) => c.timestamp <= currentTime).slice(-300),
        "15m": (sourceCandles["15m"] ?? []).filter((c) => c.timestamp <= currentTime).slice(-300),
        "5m": (sourceCandles["5m"] ?? []).filter((c) => c.timestamp <= currentTime).slice(-300)
      };
      const { signal } = this.signalEngine.analyze(symbol, candles);
      if (signal.recommended_action === "wait" || !signal.invalidation_level) {
        noTradeCount += 1;
        continue;
      }
      const entry = thirtyMinute[index].close;
      const risk = Math.abs(entry - signal.invalidation_level);
      if (!Number.isFinite(risk) || risk <= 0) {
        noTradeCount += 1;
        continue;
      }
      const target = signal.recommended_action === "buy" ? entry + risk * 1.5 : entry - risk * 1.5;
      const future = thirtyMinute.slice(index + 1, index + 9);
      const result = simulateCandleTrade(signal.recommended_action, entry, signal.invalidation_level, target, future);
      trades.push({ ...result, timeframe: signal.timeframe, confidenceLevel: signal.confidence_level });
    }

    return { metrics: computeBacktestMetrics(trades, noTradeCount), trades };
  }
}

function simulateTrade(
  action: "buy" | "sell",
  entry: number,
  invalidation: number,
  target: number,
  ticks: Tick[],
  entryEpoch: number,
  holdingMinutes: number
): Omit<BacktestTrade, "timeframe" | "confidenceLevel"> | undefined {
  const future = ticks.filter((tick) => tick.epoch > entryEpoch && tick.epoch <= entryEpoch + holdingMinutes * 60);
  if (!future.length) return undefined;
  const risk = Math.abs(entry - invalidation);
  for (const tick of future) {
    if (action === "buy" && tick.quote <= invalidation) return { action, entry, invalidation, target, exit: invalidation, result: "loss", returnR: -1 };
    if (action === "buy" && tick.quote >= target) return { action, entry, invalidation, target, exit: target, result: "win", returnR: Math.abs(target - entry) / risk };
    if (action === "sell" && tick.quote >= invalidation) return { action, entry, invalidation, target, exit: invalidation, result: "loss", returnR: -1 };
    if (action === "sell" && tick.quote <= target) return { action, entry, invalidation, target, exit: target, result: "win", returnR: Math.abs(entry - target) / risk };
  }
  const exit = future.at(-1)!.quote;
  const pnl = action === "buy" ? exit - entry : entry - exit;
  return { action, entry, invalidation, target, exit, result: "expired", returnR: risk ? pnl / risk : 0 };
}

function simulateCandleTrade(
  action: "buy" | "sell",
  entry: number,
  invalidation: number,
  target: number,
  candles: Candle[]
): Omit<BacktestTrade, "timeframe" | "confidenceLevel"> {
  const risk = Math.abs(entry - invalidation);
  for (const candle of candles) {
    if (action === "buy" && candle.low <= invalidation) return { action, entry, invalidation, target, exit: invalidation, result: "loss", returnR: -1 };
    if (action === "buy" && candle.high >= target) return { action, entry, invalidation, target, exit: target, result: "win", returnR: Math.abs(target - entry) / risk };
    if (action === "sell" && candle.high >= invalidation) return { action, entry, invalidation, target, exit: invalidation, result: "loss", returnR: -1 };
    if (action === "sell" && candle.low <= target) return { action, entry, invalidation, target, exit: target, result: "win", returnR: Math.abs(entry - target) / risk };
  }
  const exit = candles.at(-1)?.close ?? entry;
  const pnl = action === "buy" ? exit - entry : entry - exit;
  return { action, entry, invalidation, target, exit, result: "expired", returnR: risk ? pnl / risk : 0 };
}
