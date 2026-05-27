import Fastify from "fastify";
import cors from "@fastify/cors";
import rateLimit from "@fastify/rate-limit";
import pino from "pino";
import { config } from "../config.js";
import { CandleAggregator } from "../data/candleAggregator.js";
import { DerivWebSocketClient } from "../data/derivWebSocket.js";
import { TickStore } from "../data/tickStore.js";
import { SignalEngine } from "../strategy/signalEngine.js";
import { MlConfirmationClient } from "../strategy/mlClient.js";
import { AppState } from "./appState.js";
import { registerRoutes } from "./routes.js";
import { notifyN8nIfHighConfidence } from "../integrations/n8n.js";
const logger = pino({ name: "deriv-ws" });
const app = Fastify({
    logger: {
        transport: process.env.NODE_ENV === "production" ? undefined : { target: "pino-pretty" }
    }
});
await app.register(cors, { origin: true });
await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
app.setErrorHandler((error, request, reply) => {
    app.log.error({ error, url: request.url }, "request failed");
    reply.status(error.statusCode ?? 500).send({ error: "Request failed", message: error.message });
});
const state = new AppState();
const store = await TickStore.create(config.storage.databasePath);
const aggregator = new CandleAggregator();
const signalEngine = new SignalEngine();
const mlClient = new MlConfirmationClient();
let analysisInFlight = false;
let analysisTimer;
await registerRoutes(app, state, { store, mlClient });
if (config.deriv.enableLive) {
    const deriv = new DerivWebSocketClient(config.deriv.endpoint, config.deriv.symbol, logger);
    state.log("info", "Starting live Deriv subscription", { symbol: config.deriv.symbol });
    deriv.on("tick", (tick) => {
        if (!store.insertTick(tick))
            return;
        state.pushTick(tick);
        for (const candle of aggregator.update(tick, ["5m", "15m", "30m", "4h", "12h"])) {
            store.insertCandle(candle);
            state.upsertCandle(candle);
        }
        if (!state.latestSignal)
            void analyzeAndPublish();
    });
    deriv.on("historical", (message) => {
        for (const raw of message.candles ?? []) {
            const timeframe = (Object.entries(config.timeframes).find(([, value]) => value === message.granularity)?.[0] ?? "30m");
            const candle = {
                symbol: config.deriv.symbol,
                timeframe,
                timestamp: Number(raw.epoch),
                open: Number(raw.open),
                high: Number(raw.high),
                low: Number(raw.low),
                close: Number(raw.close),
                tickCount: 1
            };
            store.insertCandle(candle);
            state.upsertCandle(candle);
            if (timeframe === "4h") {
                const derived12h = derive12hFrom4h(candle);
                store.insertCandle(derived12h);
                state.upsertCandle(derived12h);
            }
        }
        void analyzeAndPublish();
    });
    deriv.on("status", (status) => logger.info({ status }, "Deriv connection status"));
    deriv.on("status", (status) => state.log("info", "Deriv connection status", { status }));
    deriv.connect();
    analysisTimer = setInterval(() => {
        void analyzeAndPublish();
    }, config.analysis.refreshMs);
    for (const timeframe of ["5m", "15m", "30m", "4h"]) {
        deriv.fetchHistoricalCandles(config.timeframes[timeframe], 500);
    }
}
else {
    logger.warn("ENABLE_LIVE_DERIV=false; API is running without live market subscription");
}
await app.listen({ host: config.api.host, port: config.api.port });
async function analyzeAndPublish() {
    if (analysisInFlight)
        return;
    analysisInFlight = true;
    try {
        const modelVote = await mlClient.getForecastVote(state.candles["30m"] ?? []);
        const analysis = signalEngine.analyze(config.deriv.symbol, state.candles, modelVote);
        state.marketState = analysis.marketState;
        state.pushSignal(analysis.signal);
        void notifyN8nIfHighConfidence(analysis.signal);
    }
    finally {
        analysisInFlight = false;
    }
}
function derive12hFrom4h(candle) {
    const timestamp = Math.floor(candle.timestamp / config.timeframes["12h"]) * config.timeframes["12h"];
    const existing = state.candles["12h"]?.find((item) => item.timestamp === timestamp);
    return {
        symbol: candle.symbol,
        timeframe: "12h",
        timestamp,
        open: existing?.open ?? candle.open,
        high: Math.max(existing?.high ?? candle.high, candle.high),
        low: Math.min(existing?.low ?? candle.low, candle.low),
        close: candle.close,
        tickCount: (existing?.tickCount ?? 0) + candle.tickCount
    };
}
