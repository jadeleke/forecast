import EventEmitter from "node:events";
import WebSocket from "ws";
import pino from "pino";
export class DerivWebSocketClient extends EventEmitter {
    endpoint;
    symbol;
    logger;
    ws;
    reconnectTimer;
    manuallyClosed = false;
    seenTicks = new Set();
    historicalRequests = new Map();
    pendingHistoricalRequests = [];
    requestId = 100;
    constructor(endpoint, symbol, logger = pino({ name: "deriv-ws" })) {
        super();
        this.endpoint = endpoint;
        this.symbol = symbol;
        this.logger = logger;
    }
    connect() {
        this.manuallyClosed = false;
        this.logger.info({ endpoint: this.endpoint, symbol: this.symbol }, "connecting to Deriv WebSocket");
        this.ws = new WebSocket(this.endpoint);
        this.ws.on("open", () => {
            this.emit("status", "connected");
            this.subscribeTicks();
            this.flushHistoricalRequests();
        });
        this.ws.on("message", (raw) => this.handleMessage(raw.toString()));
        this.ws.on("error", (error) => {
            this.logger.error({ error }, "Deriv WebSocket error");
            this.emit("error", error);
        });
        this.ws.on("close", () => {
            this.emit("status", "disconnected");
            if (!this.manuallyClosed)
                this.scheduleReconnect();
        });
    }
    close() {
        this.manuallyClosed = true;
        if (this.reconnectTimer)
            clearTimeout(this.reconnectTimer);
        this.ws?.close();
    }
    fetchHistoricalCandles(granularitySeconds, count = 500) {
        if (this.ws?.readyState !== WebSocket.OPEN) {
            this.pendingHistoricalRequests.push({ granularitySeconds, count });
            return;
        }
        const reqId = this.requestId++;
        this.historicalRequests.set(reqId, granularitySeconds);
        this.send({
            ticks_history: this.symbol,
            adjust_start_time: 1,
            count,
            end: "latest",
            style: "candles",
            granularity: granularitySeconds,
            req_id: reqId
        });
    }
    subscribeTicks() {
        this.send({ ticks: this.symbol, subscribe: 1, req_id: 1 });
    }
    flushHistoricalRequests() {
        const pending = [...this.pendingHistoricalRequests];
        this.pendingHistoricalRequests = [];
        for (const request of pending) {
            this.fetchHistoricalCandles(request.granularitySeconds, request.count);
        }
    }
    send(payload) {
        if (this.ws?.readyState === WebSocket.OPEN)
            this.ws.send(JSON.stringify(payload));
    }
    handleMessage(raw) {
        const message = JSON.parse(raw);
        if (message.error) {
            this.logger.error({ error: message.error }, "Deriv API error");
            return;
        }
        if (message.msg_type === "tick" && message.tick) {
            const tick = {
                symbol: message.tick.symbol,
                epoch: Number(message.tick.epoch),
                quote: Number(message.tick.quote)
            };
            const key = `${tick.symbol}:${tick.epoch}:${tick.quote}`;
            if (this.seenTicks.has(key))
                return;
            this.seenTicks.add(key);
            if (this.seenTicks.size > 50_000)
                this.seenTicks.clear();
            this.emit("tick", tick);
        }
        if (message.msg_type === "candles") {
            const reqId = Number(message.req_id);
            this.emit("historical", { ...message, granularity: this.historicalRequests.get(reqId) });
        }
    }
    scheduleReconnect() {
        const delayMs = 3000;
        this.logger.warn({ delayMs }, "Deriv WebSocket disconnected, scheduling reconnect");
        this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
    }
}
