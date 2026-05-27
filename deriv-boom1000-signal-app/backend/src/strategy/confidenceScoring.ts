import { config } from "../config.js";

export interface ConfidenceInputs {
  trendAligned: boolean;
  zoneQuality: number;
  candleConfirmed: boolean;
  momentumConfirmed: boolean;
  timeframeAligned: boolean;
  riskRewardOk: boolean;
}

export function scoreConfidence(inputs: ConfidenceInputs): { score: number; reasons: string[] } {
  const points = config.strategy.scoring;
  let score = 0;
  const reasons: string[] = [];

  if (inputs.trendAligned) {
    score += points.trendAlignment;
    reasons.push("Trend alignment supports the signal");
  }
  if (inputs.zoneQuality > 0) {
    const zonePoints = Math.round(points.zoneQuality * Math.min(1, inputs.zoneQuality / 100));
    score += zonePoints;
    reasons.push(`Nearby zone quality contributed ${zonePoints} points`);
  }
  if (inputs.candleConfirmed) {
    score += points.candleConfirmation;
    reasons.push("Candle rejection or breakout confirmation is present");
  }
  if (inputs.momentumConfirmed) {
    score += points.momentumConfirmation;
    reasons.push("Momentum confirmation supports the direction");
  }
  if (inputs.timeframeAligned) {
    score += points.multiTimeframeAlignment;
    reasons.push("Primary and confirmation timeframes are aligned");
  }
  if (inputs.riskRewardOk) {
    score += points.riskReward;
    reasons.push("Risk/reward meets the configured minimum");
  }

  return { score: Math.min(100, score), reasons };
}
