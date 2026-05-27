import type { Candle, PriceZone, SwingPoint } from "../types/market.js";

export function buildSupportResistanceZones(candles: Candle[], swings: SwingPoint[], toleranceAtr: number): PriceZone[] {
  const zones: PriceZone[] = [];
  for (const swing of swings.slice(-80)) {
    const width = Math.max(toleranceAtr, swing.price * 0.0004);
    const type = swing.type === "low" ? "support" : "resistance";
    const existing = zones.find((zone) => zone.type === type && Math.abs(mid(zone) - swing.price) <= width);
    if (existing) {
      existing.low = Math.min(existing.low, swing.price - width);
      existing.high = Math.max(existing.high, swing.price + width);
      existing.touches += 1;
      existing.score += 8 + Math.min(swing.strength, width * 3);
      existing.lastTouchedAt = Math.max(existing.lastTouchedAt, swing.timestamp);
      continue;
    }
    zones.push({
      id: `${type}-${swing.timestamp}`,
      type,
      low: swing.price - width,
      high: swing.price + width,
      score: 20 + Math.min(swing.strength, width * 4),
      touches: 1,
      lastTouchedAt: swing.timestamp,
      broken: false,
      reasons: [`${type} formed from swing ${swing.type}`]
    });
  }

  const lastClose = candles.at(-1)?.close ?? 0;
  return zones
    .map((zone) => ({
      ...zone,
      score: Math.min(100, zone.score + Math.min(zone.touches * 5, 25) + recencyScore(zone.lastTouchedAt, candles)),
      broken: zone.type === "support" ? lastClose < zone.low : lastClose > zone.high
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 12);
}

function mid(zone: PriceZone): number {
  return (zone.low + zone.high) / 2;
}

function recencyScore(timestamp: number, candles: Candle[]): number {
  const latest = candles.at(-1)?.timestamp ?? timestamp;
  const age = Math.max(1, latest - timestamp);
  return Math.max(0, 20 - age / 900);
}
