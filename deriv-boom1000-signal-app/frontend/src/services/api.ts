const DEFAULT_API_BASE = import.meta.env.PROD ? "https://forecast-wq28.onrender.com" : "http://localhost:4000";

export const API_BASE = import.meta.env.VITE_API_BASE_URL ?? DEFAULT_API_BASE;

export async function getLatestSignal(): Promise<TradingSignal | null> {
  return getJson("/signal/latest");
}

export async function getSignalHistory(): Promise<TradingSignal[]> {
  return getJson("/signal/history");
}

export async function getMarketState(): Promise<MarketState> {
  return getJson("/api/market-state");
}

export async function runBacktest(lookbackTicks = 5000): Promise<BacktestResult> {
  return postJson("/api/backtest", { lookbackTicks, mode: "candles", limit: 5000 });
}

export async function getModelStatus(): Promise<ModelStatus> {
  return getJson("/api/model-status");
}

export async function getLogs(): Promise<LogsResponse> {
  return getJson("/api/logs");
}

async function getJson<T>(path: string): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { cache: "no-store" });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  return response.json();
}

async function postJson<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API_BASE}${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  if (!response.ok) throw new Error(`API error ${response.status}`);
  return response.json();
}

export interface Candle {
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface MarketState {
  symbol: string;
  lastPrice?: number;
  candles: Record<string, Candle[]>;
  indicators: Record<string, Record<string, unknown>>;
  trend: Record<string, string>;
  supportResistance: Zone[];
  demandSupply: Zone[];
  trendlines: unknown[];
}

export interface Zone {
  id: string;
  type: string;
  low: number;
  high: number;
  score: number;
  broken: boolean;
}

export interface TradingSignal {
  symbol: string;
  higher_timeframe_bias_12h: string;
  main_bias_4h: string;
  entry_timeframe_30m: "buy" | "sell" | "no_trade";
  buy_probability: number;
  sell_probability: number;
  confidence_level: "low" | "medium" | "high";
  recommended_action: "buy" | "sell" | "wait";
  suggested_trade_window: string;
  entry_reason: string[];
  invalid_if: string[];
  nearest_support?: number;
  nearest_resistance?: number;
  nearest_demand_zone?: Zone;
  nearest_supply_zone?: Zone;
  risk_notes: string[];
  disclaimer: string;
  paper_trading_only: boolean;
  createdAt: number;
  model?: Record<string, unknown>;
}

export interface BacktestResult {
  metrics: Record<string, unknown>;
  trades: BacktestTrade[];
}

export interface BacktestTrade {
  action: string;
  entry: number;
  invalidation: number;
  target: number;
  exit: number;
  result: string;
  returnR: number;
  timeframe: string;
  confidenceLevel: string;
}

export interface ModelStatus {
  latestModelVote: Record<string, unknown> | null;
  ml: {
    enabled: boolean;
    serviceUrl: string;
    refreshMs: number;
    lastRequestAt: number;
    cached?: Record<string, unknown>;
  } | null;
  latestSignalCreatedAt?: number;
  disclaimer?: string;
}

export interface LogsResponse {
  runtime: Array<{ level: string; message: string; createdAt: number; meta?: unknown }>;
  agentRequests: Array<{ action: string; createdAt: number; ip?: string }>;
}
