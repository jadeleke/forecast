export function detectDemandSupplyZones(candles, atrValue, trend) {
    const zones = [];
    const lookback = candles.slice(-120);
    for (let i = 3; i < lookback.length - 2; i += 1) {
        const base = lookback.slice(i - 3, i);
        const move = lookback[i];
        const body = Math.abs(move.close - move.open);
        const baseRange = Math.max(...base.map((c) => c.high)) - Math.min(...base.map((c) => c.low));
        if (body < atrValue * 1.2 || baseRange > atrValue * 1.5)
            continue;
        const bullish = move.close > move.open;
        const low = Math.min(...base.map((c) => c.low));
        const high = Math.max(...base.map((c) => c.high));
        const type = bullish ? "demand" : "supply";
        const retests = lookback.slice(i + 1).filter((c) => c.low <= high && c.high >= low).length;
        const freshness = Math.max(0, 30 - retests * 10);
        const alignment = (type === "demand" && trend === "bullish") || (type === "supply" && trend === "bearish") ? 15 : 0;
        zones.push({
            id: `${type}-${move.timestamp}`,
            type,
            low,
            high,
            score: Math.min(100, 30 + freshness + alignment + Math.min(25, body / Math.max(atrValue, 0.0001) * 8)),
            touches: retests,
            lastTouchedAt: move.timestamp,
            broken: bullish ? (candles.at(-1)?.close ?? high) < low : (candles.at(-1)?.close ?? low) > high,
            reasons: [`${type} zone after ${bullish ? "bullish" : "bearish"} displacement from base`]
        });
    }
    return zones.sort((a, b) => b.score - a.score).slice(0, 8);
}
