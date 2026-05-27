import fs from "node:fs";
import path from "node:path";
import { config } from "../config.js";
import { TickStore } from "../data/tickStore.js";
import type { Timeframe } from "../types/market.js";

const timeframe = (process.argv[2] ?? "30m") as Timeframe;
const outputPath = process.argv[3] ?? `../ml-service/data/${config.deriv.symbol}_${timeframe}.csv`;

const store = await TickStore.create(config.storage.databasePath);
const candles = store.getAllCandles(config.deriv.symbol, timeframe);

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
const header = "timestamp,open,high,low,close,tick_count\n";
const body = candles.map((c) => `${c.timestamp},${c.open},${c.high},${c.low},${c.close},${c.tickCount}`).join("\n");
fs.writeFileSync(outputPath, header + body);
console.log(`Exported ${candles.length} ${timeframe} candles to ${outputPath}`);
store.close();
