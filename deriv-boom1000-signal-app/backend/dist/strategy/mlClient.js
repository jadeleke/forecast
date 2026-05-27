import { config } from "../config.js";
export class MlConfirmationClient {
    cached;
    inFlight;
    lastRequestAt = 0;
    async getForecastVote(candles) {
        if (!config.ml.enabled || candles.length < 30)
            return undefined;
        const now = Date.now();
        if (this.cached && now - this.lastRequestAt < config.ml.refreshMs)
            return this.cached;
        if (this.inFlight)
            return this.inFlight;
        this.lastRequestAt = now;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), config.ml.requestTimeoutMs);
        this.inFlight = (async () => {
            const response = await fetch(`${config.ml.serviceUrl}/forecast`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ timeframe: "30m", prediction_length: 3, candles: candles.slice(-240) }),
                signal: controller.signal
            });
            if (!response.ok)
                return this.cached;
            const payload = await response.json();
            this.cached = payload;
            return payload;
        })();
        try {
            return await this.inFlight;
        }
        catch {
            return this.cached;
        }
        finally {
            clearTimeout(timeout);
            this.inFlight = undefined;
        }
    }
    getStatus() {
        return {
            enabled: config.ml.enabled,
            serviceUrl: config.ml.serviceUrl,
            refreshMs: config.ml.refreshMs,
            lastRequestAt: this.lastRequestAt,
            cached: this.cached
        };
    }
}
