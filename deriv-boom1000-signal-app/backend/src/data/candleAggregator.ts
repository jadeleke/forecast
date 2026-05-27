import { config } from "../config.js";
import type { Candle, Tick, Timeframe } from "../types/market.js";

export class CandleAggregator {
  private candles = new Map<string, Candle>();

  update(tick: Tick, timeframes: Timeframe[] = ["5m", "15m", "30m", "4h", "12h"]): Candle[] {
    return timeframes.map((timeframe) => this.updateTimeframe(tick, timeframe));
  }

  hydrate(candles: Candle[]): void {
    for (const candle of candles) {
      this.candles.set(this.key(candle.symbol, candle.timeframe, candle.timestamp), { ...candle });
    }
  }

  private updateTimeframe(tick: Tick, timeframe: Timeframe): Candle {
    const seconds = config.timeframes[timeframe];
    const timestamp = Math.floor(tick.epoch / seconds) * seconds;
    const key = this.key(tick.symbol, timeframe, timestamp);
    const existing = this.candles.get(key);

    if (!existing) {
      const candle: Candle = {
        symbol: tick.symbol,
        timeframe,
        timestamp,
        open: tick.quote,
        high: tick.quote,
        low: tick.quote,
        close: tick.quote,
        tickCount: 1
      };
      this.candles.set(key, candle);
      return candle;
    }

    existing.high = Math.max(existing.high, tick.quote);
    existing.low = Math.min(existing.low, tick.quote);
    existing.close = tick.quote;
    existing.tickCount += 1;
    return { ...existing };
  }

  private key(symbol: string, timeframe: Timeframe, timestamp: number): string {
    return `${symbol}:${timeframe}:${timestamp}`;
  }
}
