import type { PriceZone, Timeframe } from "./market.js";

export type Bias = "bullish" | "bearish" | "neutral";
export type EntryDecision = "buy" | "sell" | "no_trade";
export type RecommendedAction = "buy" | "sell" | "wait";
export type ConfidenceLevel = "low" | "medium" | "high";

export interface ModelVote {
  buy_probability: number;
  sell_probability: number;
  no_trade_probability: number;
  final_model_vote: EntryDecision;
  model_confidence: number;
}

export interface SignalScoreBreakdown {
  bullish: Record<string, number>;
  bearish: Record<string, number>;
  bullish_total: number;
  bearish_total: number;
}

export interface TradingSignal {
  symbol: string;
  higher_timeframe_bias_12h: Bias;
  main_bias_4h: Bias;
  entry_timeframe_30m: EntryDecision;
  buy_probability: number;
  sell_probability: number;
  confidence_level: ConfidenceLevel;
  recommended_action: RecommendedAction;
  suggested_trade_window: string;
  entry_reason: string[];
  invalid_if: string[];
  nearest_support?: number;
  nearest_resistance?: number;
  nearest_demand_zone?: PriceZone;
  nearest_supply_zone?: PriceZone;
  risk_notes: string[];
  timeframe: Timeframe;
  invalidation_level?: number;
  score_breakdown: SignalScoreBreakdown;
  model?: ModelVote;
  disclaimer: string;
  paper_trading_only: true;
  createdAt: number;
}
