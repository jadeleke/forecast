import { Activity, BarChart3, Brain, ListTree } from "lucide-react";
import { useState } from "react";
import { BacktestPage } from "./pages/BacktestPage";
import { Dashboard } from "./pages/Dashboard";
import { LogsPage } from "./pages/LogsPage";
import { ModelPage } from "./pages/ModelPage";

type Tab = "dashboard" | "backtest" | "model" | "logs";

export function App() {
  const [tab, setTab] = useState<Tab>("dashboard");
  return (
    <>
      <nav>
        <strong>BOOM1000 Signal Console</strong>
        <button className={tab === "dashboard" ? "active" : ""} onClick={() => setTab("dashboard")}><Activity size={16} /> Live</button>
        <button className={tab === "backtest" ? "active" : ""} onClick={() => setTab("backtest")}><BarChart3 size={16} /> Backtest</button>
        <button className={tab === "model" ? "active" : ""} onClick={() => setTab("model")}><Brain size={16} /> Model</button>
        <button className={tab === "logs" ? "active" : ""} onClick={() => setTab("logs")}><ListTree size={16} /> Logs</button>
      </nav>
      {tab === "dashboard" && <Dashboard />}
      {tab === "backtest" && <BacktestPage />}
      {tab === "model" && <ModelPage />}
      {tab === "logs" && <LogsPage />}
    </>
  );
}
