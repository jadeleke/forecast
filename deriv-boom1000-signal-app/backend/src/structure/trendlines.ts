import type { Candle, SwingPoint, Trendline } from "../types/market.js";

export function detectTrendlines(candles: Candle[], swings: SwingPoint[]): Trendline[] {
  const latestClose = candles.at(-1)?.close ?? 0;
  const lines: Trendline[] = [];
  for (const type of ["low", "high"] as const) {
    const points = swings.filter((s) => s.type === type).slice(-8);
    for (let i = 0; i < points.length - 1; i += 1) {
      const a = points[i];
      const b = points[i + 1];
      const ascending = b.price > a.price;
      const lineType = ascending ? "ascending" : "descending";
      const touches = points.filter((point) => Math.abs(point.price - interpolate(a, b, point.timestamp)) <= Math.abs(b.price - a.price) * 0.25 + 0.5).length;
      if (touches < 3) continue;
      const projected = interpolate(a, b, candles.at(-1)?.timestamp ?? b.timestamp);
      const broken = type === "low" ? latestClose < projected : latestClose > projected;
      lines.push({
        id: `${lineType}-${a.timestamp}-${b.timestamp}`,
        type: lineType,
        points: [a, b],
        touches,
        score: Math.min(100, touches * 20 + Math.abs(b.price - a.price)),
        broken
      });
    }
  }
  return lines.sort((a, b) => b.score - a.score).slice(0, 4);
}

function interpolate(a: SwingPoint, b: SwingPoint, timestamp: number): number {
  if (b.timestamp === a.timestamp) return b.price;
  const slope = (b.price - a.price) / (b.timestamp - a.timestamp);
  return a.price + slope * (timestamp - a.timestamp);
}
