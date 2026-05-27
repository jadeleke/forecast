export interface BacktestTrade {
  action: "buy" | "sell";
  entry: number;
  invalidation: number;
  target: number;
  exit: number;
  result: "win" | "loss" | "expired";
  returnR: number;
  timeframe: string;
  confidenceLevel: "low" | "medium" | "high";
}

export interface BacktestMetrics {
  winRate: number;
  averageWin: number;
  averageLoss: number;
  profitFactor: number;
  maximumDrawdown: number;
  numberOfTrades: number;
  distribution: { buy: number; sell: number; no_trade: number };
  performanceByTimeframe: Record<string, number>;
  performanceByConfidenceLevel: Record<string, number>;
}

export function computeBacktestMetrics(trades: BacktestTrade[], noTradeCount: number): BacktestMetrics {
  let equity = 0;
  let peak = 0;
  let maxDrawdown = 0;
  const wins = trades.filter((t) => t.result === "win");
  const losses = trades.filter((t) => t.result === "loss");
  const grossWin = wins.reduce((sum, trade) => sum + Math.max(0, trade.returnR), 0);
  const grossLoss = Math.abs(losses.reduce((sum, trade) => sum + Math.min(0, trade.returnR), 0));
  for (const trade of trades) {
    equity += trade.returnR;
    peak = Math.max(peak, equity);
    maxDrawdown = Math.max(maxDrawdown, peak - equity);
  }
  return {
    winRate: trades.length ? wins.length / trades.length : 0,
    averageWin: avg(wins.map((t) => t.returnR)),
    averageLoss: avg(losses.map((t) => t.returnR)),
    profitFactor: grossLoss ? grossWin / grossLoss : grossWin,
    maximumDrawdown: maxDrawdown,
    numberOfTrades: trades.length,
    distribution: {
      buy: trades.filter((t) => t.action === "buy").length,
      sell: trades.filter((t) => t.action === "sell").length,
      no_trade: noTradeCount
    },
    performanceByTimeframe: groupAverage(trades, "timeframe"),
    performanceByConfidenceLevel: groupAverage(trades, "confidenceLevel")
  };
}

function groupAverage<T extends keyof BacktestTrade>(trades: BacktestTrade[], key: T): Record<string, number> {
  const grouped = new Map<string, number[]>();
  for (const trade of trades) {
    const group = String(trade[key]);
    grouped.set(group, [...(grouped.get(group) ?? []), trade.returnR]);
  }
  return Object.fromEntries([...grouped.entries()].map(([group, values]) => [group, avg(values)]));
}

function avg(values: number[]): number {
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}
