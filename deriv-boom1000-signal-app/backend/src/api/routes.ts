import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { BacktestEngine } from "../backtest/backtestEngine.js";
import type { AppState } from "./appState.js";
import type { TickStore } from "../data/tickStore.js";
import type { MlConfirmationClient } from "../strategy/mlClient.js";
import type { Timeframe } from "../types/market.js";

export async function registerRoutes(app: FastifyInstance, state: AppState, deps?: { store?: TickStore; mlClient?: MlConfirmationClient }) {
  app.get("/health", async () => ({ ok: true, timestamp: Date.now() }));
  app.get("/api/latest-signal", async () => state.latestSignal ?? null);
  app.get("/signal/latest", async () => state.latestSignal ?? null);
  app.get("/signal/history", async () => state.signalHistory);
  app.get("/api/market-state", async () => state.marketState);
  app.get("/api/logs", async () => ({
    runtime: state.runtimeLogs,
    agentRequests: state.agentRequestLog
  }));
  app.get("/api/model-status", async () => ({
    latestModelVote: state.latestSignal?.model ?? null,
    ml: deps?.mlClient?.getStatus() ?? null,
    latestSignalCreatedAt: state.latestSignal?.createdAt,
    disclaimer: state.latestSignal?.disclaimer
  }));
  app.post("/webhook/signal", async () => state.latestSignal ?? { signal: "WAIT", reason: "No signal generated yet" });
  app.post("/api/backtest", async (request) => {
    const schema = z.object({
      lookbackTicks: z.number().int().min(100).max(20000).default(5000),
      mode: z.enum(["ticks", "candles"]).default("candles"),
      timeframe: z.enum(["30m", "4h", "12h", "15m", "5m"]).default("30m"),
      limit: z.number().int().min(100).max(10000).default(5000)
    });
    const parsed = schema.parse(request.body ?? {});
    if (parsed.mode === "candles" && deps?.store) {
      const timeframes: Timeframe[] = ["5m", "15m", "30m", "4h", "12h"];
      const candles = Object.fromEntries(timeframes.map((timeframe) => [timeframe, deps.store!.getCandles(state.marketState.symbol, timeframe, parsed.limit)])) as Partial<Record<Timeframe, ReturnType<TickStore["getCandles"]>>>;
      const result = new BacktestEngine().runFromCandles(state.marketState.symbol, candles);
      state.log("info", "Backtest completed from stored candles", { trades: result.trades.length, mode: parsed.mode });
      return result;
    }
    const result = new BacktestEngine().runFromTicks(state.marketState.symbol, state.ticks.slice(-parsed.lookbackTicks));
    state.log("info", "Backtest completed from live ticks", { trades: result.trades.length, lookbackTicks: parsed.lookbackTicks });
    return result;
  });
  app.post("/openclaw/read", async (request) => {
    const schema = z.object({
      action: z.enum(["latest_signal", "signal_history", "market_state", "agent_logs"])
    });
    const parsed = schema.parse(request.body ?? {});
    state.logAgentRequest(parsed.action, request.ip);
    if (parsed.action === "latest_signal") return state.latestSignal ?? null;
    if (parsed.action === "signal_history") return state.signalHistory;
    if (parsed.action === "market_state") return state.marketState;
    return state.agentRequestLog;
  });
}
