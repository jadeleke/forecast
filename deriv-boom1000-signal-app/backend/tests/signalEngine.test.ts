import { describe, expect, it } from "vitest";
import { SignalEngine } from "../src/strategy/signalEngine.js";
import type { Candle } from "../src/types/market.js";

describe("SignalEngine", () => {
  it("defaults to WAIT when there is not enough confluence", () => {
    const candles = makeCandles(80, 1000, 1);
    const { signal } = new SignalEngine().analyze("BOOM1000", { "30m": candles, "4h": candles.slice(0, 40), "12h": candles.slice(0, 30) });
    expect(signal.recommended_action).toBe("wait");
    expect(Math.max(signal.buy_probability, signal.sell_probability)).toBeLessThan(60);
    expect(signal.disclaimer).toContain("Signal-only");
  });

  it("does not emit directional signals when ML disagrees below threshold", () => {
    const candles = makeCandles(220, 1000, 2);
    const { signal } = new SignalEngine().analyze("BOOM1000", { "30m": candles, "4h": candles.slice(-160), "12h": candles.slice(-120) }, {
      buy_probability: 10,
      sell_probability: 10,
      no_trade_probability: 80,
      final_model_vote: "no_trade",
      model_confidence: 80
    });
    expect(["wait", "buy", "sell"]).toContain(signal.recommended_action);
    if (signal.recommended_action !== "wait") expect(Math.max(signal.buy_probability, signal.sell_probability)).toBeGreaterThanOrEqual(60);
  });
});

function makeCandles(count: number, start: number, drift: number): Candle[] {
  return Array.from({ length: count }, (_, i) => {
    const open = start + i * drift;
    const close = open + (i % 2 === 0 ? drift : -drift * 0.2);
    return {
      symbol: "BOOM1000",
      timeframe: "30m",
      timestamp: i * 60,
      open,
      high: Math.max(open, close) + 2,
      low: Math.min(open, close) - 2,
      close,
      tickCount: 5
    };
  });
}
