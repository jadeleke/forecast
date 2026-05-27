export function rsi(values, period = 14) {
    const out = Array(values.length).fill(undefined);
    if (values.length <= period)
        return out;
    let gains = 0;
    let losses = 0;
    for (let i = 1; i <= period; i += 1) {
        const diff = values[i] - values[i - 1];
        if (diff >= 0)
            gains += diff;
        else
            losses -= diff;
    }
    let avgGain = gains / period;
    let avgLoss = losses / period;
    out[period] = toRsi(avgGain, avgLoss);
    for (let i = period + 1; i < values.length; i += 1) {
        const diff = values[i] - values[i - 1];
        avgGain = (avgGain * (period - 1) + Math.max(diff, 0)) / period;
        avgLoss = (avgLoss * (period - 1) + Math.max(-diff, 0)) / period;
        out[i] = toRsi(avgGain, avgLoss);
    }
    return out;
}
function toRsi(avgGain, avgLoss) {
    if (avgLoss === 0)
        return 100;
    const rs = avgGain / avgLoss;
    return 100 - 100 / (1 + rs);
}
