import EventEmitter from "node:events";
import WebSocket from "ws";
import pino from "pino";
import type { Tick } from "../types/market.js";

interface DerivTickMessage {
  msg_type?: string;
  req_id?: number;
  tick?: { symbol: string; epoch: number; quote: number };
  error?: { code: string; message: string };
}

export class DerivWebSocketClient extends EventEmitter {
  private ws?: WebSocket;
  private reconnectTimer?: NodeJS.Timeout;
  private manuallyClosed = false;
  private seenTicks = new Set<string>();
  private historicalRequests = new Map<number, number>();
  private pendingHistoricalRequests: Array<{ granularitySeconds: number; count: number }> = [];
  private requestId = 100;

  constructor(
    private endpoint: string,
    private symbol: string,
    private logger = pino({ name: "deriv-ws" })
  ) {
    super();
  }

  connect(): void {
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
      if (!this.manuallyClosed) this.scheduleReconnect();
    });
  }

  close(): void {
    this.manuallyClosed = true;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }

  fetchHistoricalCandles(granularitySeconds: number, count = 500): void {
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

  private subscribeTicks(): void {
    this.send({ ticks: this.symbol, subscribe: 1, req_id: 1 });
  }

  private flushHistoricalRequests(): void {
    const pending = [...this.pendingHistoricalRequests];
    this.pendingHistoricalRequests = [];
    for (const request of pending) {
      this.fetchHistoricalCandles(request.granularitySeconds, request.count);
    }
  }

  private send(payload: Record<string, unknown>): void {
    if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(payload));
  }

  private handleMessage(raw: string): void {
    const message = JSON.parse(raw) as DerivTickMessage & Record<string, unknown>;
    if (message.error) {
      this.logger.error({ error: message.error }, "Deriv API error");
      return;
    }
    if (message.msg_type === "tick" && message.tick) {
      const tick: Tick = {
        symbol: message.tick.symbol,
        epoch: Number(message.tick.epoch),
        quote: Number(message.tick.quote)
      };
      const key = `${tick.symbol}:${tick.epoch}:${tick.quote}`;
      if (this.seenTicks.has(key)) return;
      this.seenTicks.add(key);
      if (this.seenTicks.size > 50_000) this.seenTicks.clear();
      this.emit("tick", tick);
    }
    if (message.msg_type === "candles") {
      const reqId = Number(message.req_id);
      this.emit("historical", { ...message, granularity: this.historicalRequests.get(reqId) });
    }
  }

  private scheduleReconnect(): void {
    const delayMs = 3000;
    this.logger.warn({ delayMs }, "Deriv WebSocket disconnected, scheduling reconnect");
    this.reconnectTimer = setTimeout(() => this.connect(), delayMs);
  }
}
