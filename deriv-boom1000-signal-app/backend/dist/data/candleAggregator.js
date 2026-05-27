import { config } from "../config.js";
export class CandleAggregator {
    candles = new Map();
    update(tick, timeframes = ["5m", "15m", "30m", "4h", "12h"]) {
        return timeframes.map((timeframe) => this.updateTimeframe(tick, timeframe));
    }
    hydrate(candles) {
        for (const candle of candles) {
            this.candles.set(this.key(candle.symbol, candle.timeframe, candle.timestamp), { ...candle });
        }
    }
    updateTimeframe(tick, timeframe) {
        const seconds = config.timeframes[timeframe];
        const timestamp = Math.floor(tick.epoch / seconds) * seconds;
        const key = this.key(tick.symbol, timeframe, timestamp);
        const existing = this.candles.get(key);
        if (!existing) {
            const candle = {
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
    key(symbol, timeframe, timestamp) {
        return `${symbol}:${timeframe}:${timestamp}`;
    }
}
