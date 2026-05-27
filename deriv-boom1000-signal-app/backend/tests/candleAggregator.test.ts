import { describe, expect, it } from "vitest";
import { CandleAggregator } from "../src/data/candleAggregator.js";

describe("CandleAggregator", () => {
  it("aggregates ticks into stable timeframe buckets", () => {
    const aggregator = new CandleAggregator();
    const first = aggregator.update({ symbol: "BOOM1000", epoch: 300, quote: 100 }, ["5m"])[0];
    const second = aggregator.update({ symbol: "BOOM1000", epoch: 330, quote: 105 }, ["5m"])[0];
    const third = aggregator.update({ symbol: "BOOM1000", epoch: 601, quote: 101 }, ["5m"])[0];

    expect(first.timestamp).toBe(300);
    expect(second.open).toBe(100);
    expect(second.high).toBe(105);
    expect(second.close).toBe(105);
    expect(second.tickCount).toBe(2);
    expect(third.timestamp).toBe(600);
    expect(third.open).toBe(101);
  });
});
