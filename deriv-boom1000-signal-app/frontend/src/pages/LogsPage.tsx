import { RefreshCw } from "lucide-react";
import { useEffect, useState } from "react";
import { getLogs, type LogsResponse } from "../services/api";

export function LogsPage() {
  const [logs, setLogs] = useState<LogsResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    try {
      setError(null);
      setLogs(await getLogs());
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load logs");
    }
  };

  useEffect(() => {
    load();
    const id = window.setInterval(load, 5000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <main className="page">
      <div className="page-head">
        <h1>Logs</h1>
        <button onClick={load}><RefreshCw size={16} /> Refresh</button>
      </div>
      {error && <section className="warning panel">{error}</section>}
      <section className="panel">
        <h2>Runtime</h2>
        <div className="log-list">
          {(logs?.runtime ?? []).slice(0, 100).map((log, index) => (
            <div className={`log-row ${log.level}`} key={index}>
              <b>{log.level}</b>
              <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
              <p>{log.message}</p>
              {log.meta !== undefined && <code>{JSON.stringify(log.meta)}</code>}
            </div>
          ))}
        </div>
      </section>
      <section className="panel">
        <h2>Agent Requests</h2>
        <div className="log-list">
          {(logs?.agentRequests ?? []).slice(0, 50).map((log, index) => (
            <div className="log-row" key={index}>
              <b>{log.action}</b>
              <span>{new Date(log.createdAt).toLocaleTimeString()}</span>
              <p>{log.ip ?? "local"}</p>
            </div>
          ))}
        </div>
      </section>
    </main>
  );
}
