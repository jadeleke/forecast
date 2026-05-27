import { Play } from "lucide-react";
import { useState } from "react";
import { runBacktest, type BacktestResult } from "../services/api";

export function BacktestPage() {
  const [result, setResult] = useState<BacktestResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <main className="page">
      <div className="page-head">
        <h1>Backtest</h1>
        <button
          disabled={loading}
          onClick={async () => {
            setLoading(true);
            setError(null);
            try {
              setResult(await runBacktest());
            } catch (err) {
              setError(err instanceof Error ? err.message : "Backtest failed");
            } finally {
              setLoading(false);
            }
          }}
        >
          <Play size={16} /> {loading ? "Running" : "Run"}
        </button>
      </div>
      {error && <section className="warning panel">{error}</section>}
      <section className="metric-grid wide">
        {Object.entries(result?.metrics ?? {}).map(([key, value]) => <MetricBlock key={key} label={key} value={value} />)}
      </section>
      {result && (
        <section className="panel">
          <h2>Trades</h2>
          <p>Trades simulated: {result.trades.length}</p>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Action</th><th>Result</th><th>R</th><th>Entry</th><th>Invalidation</th><th>Target</th><th>Confidence</th></tr></thead>
              <tbody>
                {result.trades.slice(0, 50).map((trade, index) => (
                  <tr key={index}>
                    <td>{trade.action}</td>
                    <td>{trade.result}</td>
                    <td>{formatNumber(trade.returnR)}</td>
                    <td>{formatNumber(trade.entry)}</td>
                    <td>{formatNumber(trade.invalidation)}</td>
                    <td>{formatNumber(trade.target)}</td>
                    <td>{trade.confidenceLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}

function MetricBlock({ label, value }: { label: string; value: unknown }) {
  if (typeof value === "number") {
    return <div><span>{label}</span><b>{formatNumber(value)}</b></div>;
  }
  if (typeof value === "string") {
    return <div><span>{label}</span><b>{value}</b></div>;
  }
  if (value && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>);
    return (
      <div>
        <span>{label}</span>
        {entries.length === 0 ? <b>n/a</b> : entries.map(([key, nestedValue]) => (
          <p className="metric-line" key={key}>{key}: {typeof nestedValue === "number" ? formatNumber(nestedValue) : String(nestedValue)}</p>
        ))}
      </div>
    );
  }
  return <div><span>{label}</span><b>n/a</b></div>;
}

function formatNumber(value: number) {
  return Number.isInteger(value) ? value.toString() : value.toFixed(3);
}
