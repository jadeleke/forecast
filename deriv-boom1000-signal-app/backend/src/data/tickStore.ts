import fs from "node:fs";
import path from "node:path";
import initSqlJs, { type Database, type SqlJsStatic } from "sql.js";
import type { Candle, Tick, Timeframe } from "../types/market.js";

export class TickStore {
  private db: Database;

  private constructor(private databasePath: string, SQL: SqlJsStatic) {
    fs.mkdirSync(path.dirname(databasePath), { recursive: true });
    const existing = fs.existsSync(databasePath) ? fs.readFileSync(databasePath) : undefined;
    this.db = existing ? new SQL.Database(existing) : new SQL.Database();
    this.db.run(`
      CREATE TABLE IF NOT EXISTS ticks (
        symbol TEXT NOT NULL,
        epoch INTEGER NOT NULL,
        quote REAL NOT NULL,
        PRIMARY KEY(symbol, epoch, quote)
      );
      CREATE TABLE IF NOT EXISTS candles (
        symbol TEXT NOT NULL,
        timeframe TEXT NOT NULL,
        timestamp INTEGER NOT NULL,
        open REAL NOT NULL,
        high REAL NOT NULL,
        low REAL NOT NULL,
        close REAL NOT NULL,
        tick_count INTEGER NOT NULL,
        PRIMARY KEY(symbol, timeframe, timestamp)
      );
    `);
    this.persist();
  }

  static async create(databasePath: string): Promise<TickStore> {
    const SQL = await initSqlJs();
    return new TickStore(databasePath, SQL);
  }

  insertTick(tick: Tick): boolean {
    const before = this.db.getRowsModified();
    this.db.run("INSERT OR IGNORE INTO ticks(symbol, epoch, quote) VALUES (?, ?, ?)", [tick.symbol, tick.epoch, tick.quote]);
    const changed = this.db.getRowsModified() > before;
    if (changed) this.persist();
    return changed;
  }

  insertCandle(candle: Candle): void {
    this.db.run(
      `
        INSERT INTO candles(symbol, timeframe, timestamp, open, high, low, close, tick_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(symbol, timeframe, timestamp) DO UPDATE SET
          open=excluded.open, high=excluded.high, low=excluded.low, close=excluded.close, tick_count=excluded.tick_count
      `,
      [candle.symbol, candle.timeframe, candle.timestamp, candle.open, candle.high, candle.low, candle.close, candle.tickCount]
    );
    this.persist();
  }

  getRecentTicks(symbol: string, limit = 5000): Tick[] {
    const statement = this.db.prepare("SELECT symbol, epoch, quote FROM ticks WHERE symbol = ? ORDER BY epoch DESC LIMIT ?");
    statement.bind([symbol, limit]);
    const rows: Tick[] = [];
    while (statement.step()) {
      const row = statement.getAsObject();
      rows.push({ symbol: row.symbol as string, epoch: row.epoch as number, quote: row.quote as number });
    }
    statement.free();
    return rows.reverse();
  }

  getCandles(symbol: string, timeframe: Timeframe, limit = 500): Candle[] {
    const statement = this.db.prepare("SELECT * FROM candles WHERE symbol = ? AND timeframe = ? ORDER BY timestamp DESC LIMIT ?");
    statement.bind([symbol, timeframe, limit]);
    const rows: Candle[] = [];
    while (statement.step()) {
      const row = statement.getAsObject();
      rows.push({
        symbol: row.symbol as string,
        timeframe: row.timeframe as Timeframe,
        timestamp: row.timestamp as number,
        open: row.open as number,
        high: row.high as number,
        low: row.low as number,
        close: row.close as number,
        tickCount: row.tick_count as number
      });
    }
    statement.free();
    return rows.reverse();
  }

  getAllCandles(symbol: string, timeframe: Timeframe): Candle[] {
    const statement = this.db.prepare("SELECT * FROM candles WHERE symbol = ? AND timeframe = ? ORDER BY timestamp ASC");
    statement.bind([symbol, timeframe]);
    const rows: Candle[] = [];
    while (statement.step()) {
      const row = statement.getAsObject();
      rows.push({
        symbol: row.symbol as string,
        timeframe: row.timeframe as Timeframe,
        timestamp: row.timestamp as number,
        open: row.open as number,
        high: row.high as number,
        low: row.low as number,
        close: row.close as number,
        tickCount: row.tick_count as number
      });
    }
    statement.free();
    return rows;
  }

  close(): void {
    this.db.close();
  }

  private persist(): void {
    fs.writeFileSync(this.databasePath, Buffer.from(this.db.export()));
  }
}
