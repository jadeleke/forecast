export function ema(values: number[], period: number): Array<number | undefined> {
  if (period <= 0) throw new Error("EMA period must be positive");
  const out: Array<number | undefined> = [];
  const multiplier = 2 / (period + 1);
  let previous: number | undefined;

  for (let i = 0; i < values.length; i += 1) {
    if (i < period - 1) {
      out.push(undefined);
      continue;
    }
    if (i === period - 1) {
      previous = values.slice(0, period).reduce((sum, value) => sum + value, 0) / period;
    } else {
      previous = values[i] * multiplier + (previous as number) * (1 - multiplier);
    }
    out.push(previous);
  }
  return out;
}
