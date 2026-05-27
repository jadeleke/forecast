import { config } from "../config.js";
import type { TradingSignal } from "../types/signal.js";

export const n8nSignalWebhookContract = {
  endpoint: "POST /webhook/signal",
  latestSignal: "GET /api/latest-signal",
  note: "Use IF nodes to alert only when signal is BUY/SELL and confidence meets your threshold. Do not auto-place trades in v1."
};

export async function notifyN8nIfHighConfidence(signal: TradingSignal): Promise<void> {
  const probability = Math.max(signal.buy_probability, signal.sell_probability);
  if (!config.n8n.webhookUrl || signal.recommended_action === "wait" || probability < config.n8n.minNotificationProbability) return;
  await fetch(config.n8n.webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      symbol: signal.symbol,
      action: signal.recommended_action,
      probability,
      timeframe: signal.timeframe,
      reason: signal.entry_reason,
      invalidation_level: signal.invalidation_level,
      disclaimer: signal.disclaimer
    })
  }).catch(() => undefined);
}
