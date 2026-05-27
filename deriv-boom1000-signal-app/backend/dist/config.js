import "dotenv/config";
export const config = {
    deriv: {
        endpoint: process.env.DERIV_WS_ENDPOINT ?? "wss://api.derivws.com/trading/v1/options/ws/public",
        symbol: process.env.DERIV_SYMBOL ?? "BOOM1000",
        enableLive: process.env.ENABLE_LIVE_DERIV === "true"
    },
    n8n: {
        webhookUrl: process.env.N8N_WEBHOOK_URL ?? "",
        minNotificationProbability: Number(process.env.N8N_MIN_PROBABILITY ?? 80)
    },
    api: {
        host: process.env.BACKEND_HOST ?? "0.0.0.0",
        port: Number(process.env.BACKEND_PORT ?? 4000)
    },
    storage: {
        databasePath: process.env.DATABASE_PATH ?? "./data/boom1000.sqlite"
    },
    ml: {
        serviceUrl: process.env.ML_SERVICE_URL ?? "http://localhost:8000",
        enabled: process.env.ML_SERVICE_ENABLED === "true",
        minDirectionalConfidence: 55,
        requestTimeoutMs: Number(process.env.ML_REQUEST_TIMEOUT_MS ?? 2500),
        refreshMs: Number(process.env.ML_REFRESH_MS ?? 30000)
    },
    analysis: {
        refreshMs: Number(process.env.ANALYSIS_REFRESH_MS ?? 30000)
    },
    risk: {
        maxRiskPerTradePercent: Number(process.env.MAX_RISK_PER_TRADE_PERCENT ?? 1),
        atrStopBuffer: 0.6,
        minRiskReward: 1.5
    },
    strategy: {
        confidenceThresholds: {
            strong: 75,
            moderate: 60
        },
        scoring: {
            trendAlignment: 20,
            zoneQuality: 25,
            candleConfirmation: 15,
            momentumConfirmation: 15,
            multiTimeframeAlignment: 15,
            riskReward: 10
        },
        rsi: {
            overbought: 75,
            oversold: 25
        },
        lookbackCandles: 240
    },
    timeframes: {
        "5m": 300,
        "15m": 900,
        "30m": 1800,
        "4h": 14400,
        "12h": 43200
    }
};
