import type { MarketState, Timeframe, Candle, Tick } from "../types/market.js";
import type { TradingSignal } from "../types/signal.js";
import { config } from "../config.js";

export class AppState {
  candles: Partial<Record<Timeframe, Candle[]>> = {};
  ticks: Tick[] = [];
  latestSignal?: TradingSignal;
  signalHistory: TradingSignal[] = [];
  agentRequestLog: Array<{ action: string; createdAt: number; ip?: string }> = [];
  runtimeLogs: Array<{ level: "info" | "warn" | "error"; message: string; createdAt: number; meta?: unknown }> = [];
  marketState: MarketState = {
    symbol: config.deriv.symbol,
    candles: {},
    indicators: {},
    trend: {},
    supportResistance: [],
    demandSupply: [],
    trendlines: [],
    updatedAt: Date.now()
  };

  upsertCandle(candle: Candle): void {
    const list = this.candles[candle.timeframe] ?? [];
    const last = list.at(-1);
    if (last?.timestamp === candle.timestamp) list[list.length - 1] = candle;
    else list.push(candle);
    this.candles[candle.timeframe] = list.slice(-500);
  }

  pushTick(tick: Tick): void {
    this.ticks.push(tick);
    this.ticks = this.ticks.slice(-20000);
  }

  pushSignal(signal: TradingSignal): void {
    this.latestSignal = signal;
    this.signalHistory.unshift(signal);
    this.signalHistory = this.signalHistory.slice(0, 200);
  }

  logAgentRequest(action: string, ip?: string): void {
    this.agentRequestLog.unshift({ action, ip, createdAt: Date.now() });
    this.agentRequestLog = this.agentRequestLog.slice(0, 500);
  }

  log(level: "info" | "warn" | "error", message: string, meta?: unknown): void {
    this.runtimeLogs.unshift({ level, message, meta, createdAt: Date.now() });
    this.runtimeLogs = this.runtimeLogs.slice(0, 500);
  }
}
