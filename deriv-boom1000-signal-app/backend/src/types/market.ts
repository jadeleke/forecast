export type Timeframe = "5m" | "15m" | "30m" | "4h" | "12h";
export type TrendState = "bullish" | "bearish" | "ranging";

export interface Tick {
  symbol: string;
  epoch: number;
  quote: number;
}

export interface Candle {
  symbol: string;
  timeframe: Timeframe;
  timestamp: number;
  open: number;
  high: number;
  low: number;
  close: number;
  tickCount: number;
}

export interface IndicatorSnapshot {
  ema20?: number;
  ema50?: number;
  ema200?: number;
  rsi14?: number;
  macd?: { macd: number; signal: number; histogram: number };
  atr14?: number;
}

export interface SwingPoint {
  timestamp: number;
  price: number;
  type: "high" | "low";
  strength: number;
}

export interface PriceZone {
  id: string;
  type: "support" | "resistance" | "demand" | "supply";
  low: number;
  high: number;
  score: number;
  touches: number;
  lastTouchedAt: number;
  broken: boolean;
  reasons: string[];
}

export interface Trendline {
  id: string;
  type: "ascending" | "descending";
  points: SwingPoint[];
  touches: number;
  score: number;
  broken: boolean;
}

export interface MarketState {
  symbol: string;
  lastPrice?: number;
  candles: Partial<Record<Timeframe, Candle[]>>;
  indicators: Partial<Record<Timeframe, IndicatorSnapshot>>;
  trend: Partial<Record<Timeframe, TrendState>>;
  supportResistance: PriceZone[];
  demandSupply: PriceZone[];
  trendlines: Trendline[];
  updatedAt: number;
}
