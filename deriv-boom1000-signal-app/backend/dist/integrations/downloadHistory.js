import WebSocket from "ws";
import { config } from "../config.js";
import { TickStore } from "../data/tickStore.js";
const timeframe = (process.argv[2] ?? "30m");
const total = Number(process.argv[3] ?? 5000);
const batchSize = Math.min(Number(process.argv[4] ?? 1000), 5000);
const granularity = config.timeframes[timeframe];
if (!granularity) {
    throw new Error(`Unsupported timeframe: ${timeframe}`);
}
if (timeframe === "12h") {
    throw new Error("Deriv does not support 12h candles directly. Download 4h and derive 12h locally.");
}
const store = await TickStore.create(config.storage.databasePath);
let end = "latest";
let downloaded = 0;
let oldestSeen;
while (downloaded < total) {
    const count = Math.min(batchSize, total - downloaded);
    const candles = await fetchCandles(count, end);
    if (candles.length === 0)
        break;
    for (const candle of candles) {
        store.insertCandle(candle);
        if (timeframe === "4h") {
            store.insertCandle(derive12hFrom4h(candle));
        }
    }
    downloaded += candles.length;
    const oldest = candles[0].timestamp;
    if (oldestSeen !== undefined && oldest >= oldestSeen)
        break;
    oldestSeen = oldest;
    end = oldest - granularity;
    console.log(`Downloaded ${downloaded}/${total} ${timeframe} candles; oldest=${oldest}`);
}
console.log(`Done. Stored ${downloaded} ${timeframe} candles for ${config.deriv.symbol}.`);
store.close();
function fetchCandles(count, endValue) {
    return new Promise((resolve, reject) => {
        const ws = new WebSocket(config.deriv.endpoint);
        const timeout = setTimeout(() => {
            ws.close();
            reject(new Error("Deriv history request timed out"));
        }, 20000);
        ws.on("open", () => {
            ws.send(JSON.stringify({
                ticks_history: config.deriv.symbol,
                adjust_start_time: 1,
                count,
                end: endValue,
                style: "candles",
                granularity,
                req_id: 99
            }));
        });
        ws.on("message", (raw) => {
            const message = JSON.parse(raw.toString());
            if (message.error) {
                clearTimeout(timeout);
                ws.close();
                reject(new Error(message.error.message));
                return;
            }
            if (message.msg_type !== "candles")
                return;
            clearTimeout(timeout);
            ws.close();
            resolve((message.candles ?? []).map((rawCandle) => ({
                symbol: config.deriv.symbol,
                timeframe,
                timestamp: Number(rawCandle.epoch),
                open: Number(rawCandle.open),
                high: Number(rawCandle.high),
                low: Number(rawCandle.low),
                close: Number(rawCandle.close),
                tickCount: 1
            })));
        });
        ws.on("error", (error) => {
            clearTimeout(timeout);
            reject(error);
        });
    });
}
function derive12hFrom4h(candle) {
    const timestamp = Math.floor(candle.timestamp / config.timeframes["12h"]) * config.timeframes["12h"];
    return {
        symbol: candle.symbol,
        timeframe: "12h",
        timestamp,
        open: candle.open,
        high: candle.high,
        low: candle.low,
        close: candle.close,
        tickCount: candle.tickCount
    };
}
