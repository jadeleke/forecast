import { ema } from "./ema.js";

export interface MacdPoint {
  macd: number;
  signal: number;
  histogram: number;
}

export function macd(values: number[], fast = 12, slow = 26, signalPeriod = 9): Array<MacdPoint | undefined> {
  const fastEma = ema(values, fast);
  const slowEma = ema(values, slow);
  const macdLine = values.map((_, i) =>
    fastEma[i] !== undefined && slowEma[i] !== undefined ? (fastEma[i] as number) - (slowEma[i] as number) : undefined
  );
  const compact = macdLine.filter((value): value is number => value !== undefined);
  const signalLine = ema(compact, signalPeriod);
  let signalIndex = 0;
  return macdLine.map((value) => {
    if (value === undefined) return undefined;
    const sig = signalLine[signalIndex++];
    if (sig === undefined) return undefined;
    return { macd: value, signal: sig, histogram: value - sig };
  });
}
