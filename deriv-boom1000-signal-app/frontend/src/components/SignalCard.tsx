import { AlertTriangle, Clock, Shield } from "lucide-react";
import type { TradingSignal } from "../services/api";

export function SignalCard({ signal }: { signal: TradingSignal | null }) {
  if (!signal) return <section className="panel">No signal generated yet.</section>;
  return (
    <section className={`signal-card ${signal.recommended_action}`}>
      <div className="signal-head">
        <div>
          <span className="label">Recommended action</span>
          <h2>{signal.recommended_action.toUpperCase()}</h2>
        </div>
        <strong>{signal.confidence_level}</strong>
      </div>
      <div className="metric-grid">
        <Metric label="Buy probability" value={`${signal.buy_probability}%`} />
        <Metric label="Sell probability" value={`${signal.sell_probability}%`} />
        <Metric label="12H bias" value={signal.higher_timeframe_bias_12h} />
        <Metric label="4H bias" value={signal.main_bias_4h} />
        <Metric label="Support" value={fmt(signal.nearest_support)} />
        <Metric label="Resistance" value={fmt(signal.nearest_resistance)} />
      </div>
      <div className="signal-meta">
        <span>Signal generated {new Date(signal.createdAt).toLocaleTimeString()}</span>
        <span>Probability refresh: 30s</span>
      </div>
      <div className="inline-note"><Clock size={16} /> {signal.suggested_trade_window}</div>
      {signal.model && (
        <div className="inline-note">
          ML: {String(signal.model.model ?? signal.model.provider ?? "forecast")} vote {String(signal.model.final_model_vote ?? "n/a")} at {String(signal.model.model_confidence ?? "n/a")}%
        </div>
      )}
      <ul className="reasons">{signal.entry_reason.map((reason) => <li key={reason}>{reason}</li>)}</ul>
      <div className="inline-note"><Shield size={16} /> Paper trading only: {signal.paper_trading_only ? "yes" : "no"}</div>
      <div className="warning"><AlertTriangle size={16} /> {signal.disclaimer}</div>
    </section>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><b>{value}</b></div>;
}

function fmt(value?: number) {
  return value === undefined ? "n/a" : value.toFixed(2);
}
