import { config } from "../config.js";
export class AppState {
    candles = {};
    ticks = [];
    latestSignal;
    signalHistory = [];
    agentRequestLog = [];
    runtimeLogs = [];
    marketState = {
        symbol: config.deriv.symbol,
        candles: {},
        indicators: {},
        trend: {},
        supportResistance: [],
        demandSupply: [],
        trendlines: [],
        updatedAt: Date.now()
    };
    upsertCandle(candle) {
        const list = this.candles[candle.timeframe] ?? [];
        const last = list.at(-1);
        if (last?.timestamp === candle.timestamp)
            list[list.length - 1] = candle;
        else
            list.push(candle);
        this.candles[candle.timeframe] = list.slice(-500);
    }
    pushTick(tick) {
        this.ticks.push(tick);
        this.ticks = this.ticks.slice(-20000);
    }
    pushSignal(signal) {
        this.latestSignal = signal;
        this.signalHistory.unshift(signal);
        this.signalHistory = this.signalHistory.slice(0, 200);
    }
    logAgentRequest(action, ip) {
        this.agentRequestLog.unshift({ action, ip, createdAt: Date.now() });
        this.agentRequestLog = this.agentRequestLog.slice(0, 500);
    }
    log(level, message, meta) {
        this.runtimeLogs.unshift({ level, message, meta, createdAt: Date.now() });
        this.runtimeLogs = this.runtimeLogs.slice(0, 500);
    }
}
