import fs from "node:fs";
import path from "node:path";
import initSqlJs from "sql.js";
export class TickStore {
    databasePath;
    db;
    constructor(databasePath, SQL) {
        this.databasePath = databasePath;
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
    static async create(databasePath) {
        const SQL = await initSqlJs();
        return new TickStore(databasePath, SQL);
    }
    insertTick(tick) {
        const before = this.db.getRowsModified();
        this.db.run("INSERT OR IGNORE INTO ticks(symbol, epoch, quote) VALUES (?, ?, ?)", [tick.symbol, tick.epoch, tick.quote]);
        const changed = this.db.getRowsModified() > before;
        if (changed)
            this.persist();
        return changed;
    }
    insertCandle(candle) {
        this.db.run(`
        INSERT INTO candles(symbol, timeframe, timestamp, open, high, low, close, tick_count)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(symbol, timeframe, timestamp) DO UPDATE SET
          open=excluded.open, high=excluded.high, low=excluded.low, close=excluded.close, tick_count=excluded.tick_count
      `, [candle.symbol, candle.timeframe, candle.timestamp, candle.open, candle.high, candle.low, candle.close, candle.tickCount]);
        this.persist();
    }
    getRecentTicks(symbol, limit = 5000) {
        const statement = this.db.prepare("SELECT symbol, epoch, quote FROM ticks WHERE symbol = ? ORDER BY epoch DESC LIMIT ?");
        statement.bind([symbol, limit]);
        const rows = [];
        while (statement.step()) {
            const row = statement.getAsObject();
            rows.push({ symbol: row.symbol, epoch: row.epoch, quote: row.quote });
        }
        statement.free();
        return rows.reverse();
    }
    getCandles(symbol, timeframe, limit = 500) {
        const statement = this.db.prepare("SELECT * FROM candles WHERE symbol = ? AND timeframe = ? ORDER BY timestamp DESC LIMIT ?");
        statement.bind([symbol, timeframe, limit]);
        const rows = [];
        while (statement.step()) {
            const row = statement.getAsObject();
            rows.push({
                symbol: row.symbol,
                timeframe: row.timeframe,
                timestamp: row.timestamp,
                open: row.open,
                high: row.high,
                low: row.low,
                close: row.close,
                tickCount: row.tick_count
            });
        }
        statement.free();
        return rows.reverse();
    }
    getAllCandles(symbol, timeframe) {
        const statement = this.db.prepare("SELECT * FROM candles WHERE symbol = ? AND timeframe = ? ORDER BY timestamp ASC");
        statement.bind([symbol, timeframe]);
        const rows = [];
        while (statement.step()) {
            const row = statement.getAsObject();
            rows.push({
                symbol: row.symbol,
                timeframe: row.timeframe,
                timestamp: row.timestamp,
                open: row.open,
                high: row.high,
                low: row.low,
                close: row.close,
                tickCount: row.tick_count
            });
        }
        statement.free();
        return rows;
    }
    close() {
        this.db.close();
    }
    persist() {
        fs.writeFileSync(this.databasePath, Buffer.from(this.db.export()));
    }
}
