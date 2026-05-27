import { ema } from "./ema.js";
export function macd(values, fast = 12, slow = 26, signalPeriod = 9) {
    const fastEma = ema(values, fast);
    const slowEma = ema(values, slow);
    const macdLine = values.map((_, i) => fastEma[i] !== undefined && slowEma[i] !== undefined ? fastEma[i] - slowEma[i] : undefined);
    const compact = macdLine.filter((value) => value !== undefined);
    const signalLine = ema(compact, signalPeriod);
    let signalIndex = 0;
    return macdLine.map((value) => {
        if (value === undefined)
            return undefined;
        const sig = signalLine[signalIndex++];
        if (sig === undefined)
            return undefined;
        return { macd: value, signal: sig, histogram: value - sig };
    });
}
