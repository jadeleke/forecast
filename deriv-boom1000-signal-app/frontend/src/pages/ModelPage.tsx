import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { getModelStatus, type ModelStatus } from "../services/api";

export function ModelPage() {
  const [status, setStatus] = useState<ModelStatus | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      setStatus(await getModelStatus());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load model status");
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, []);

  const vote = status?.latestModelVote;
  return (
    <main className="page">
      <div className="page-head">
        <h1>Model Performance</h1>
        <button onClick={load}><RefreshCw size={16} /> Refresh</button>
      </div>
      {error && <section className="warning panel">{error}</section>}
      <section className="metric-grid wide">
        <Metric label="Enabled" value={String(status?.ml?.enabled ?? false)} />
        <Metric label="Service" value={status?.ml?.serviceUrl ?? "n/a"} />
        <Metric label="Refresh" value={`${status?.ml?.refreshMs ?? 0} ms`} />
        <Metric label="Last signal" value={status?.latestSignalCreatedAt ? new Date(status.latestSignalCreatedAt).toLocaleTimeString() : "n/a"} />
        <Metric label="Provider" value={String(vote?.provider ?? "n/a")} />
        <Metric label="Vote" value={String(vote?.final_model_vote ?? "n/a")} />
        <Metric label="Model confidence" value={String(vote?.model_confidence ?? "n/a")} />
        <Metric label="Buy probability" value={String(vote?.buy_probability ?? "n/a")} />
        <Metric label="Sell probability" value={String(vote?.sell_probability ?? "n/a")} />
        <Metric label="No trade probability" value={String(vote?.no_trade_probability ?? "n/a")} />
      </section>
      <section className="panel">
        <h2>Model Message</h2>
        <p>{String(vote?.message ?? "No model vote available yet.")}</p>
      </section>
    </main>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return <div><span>{label}</span><b>{value}</b></div>;
}
