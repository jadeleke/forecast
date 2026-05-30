import { useEffect, useState } from "react";
import { API_BASE, getLatestSignal, getMarketState, getSignalHistory, type MarketState, type TradingSignal } from "../services/api";
import { MarketChart } from "../components/MarketChart";
import { SignalCard } from "../components/SignalCard";
import { saveSignalSnapshot } from "../services/supabase";

const MARKET_REFRESH_MS = 3000;

export function Dashboard() {
  const [market, setMarket] = useState<MarketState | null>(null);
  const [signal, setSignal] = useState<TradingSignal | null>(null);
  const [history, setHistory] = useState<TradingSignal[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [nextMarket, nextSignal, nextHistory] = await Promise.all([getMarketState(), getLatestSignal(), getSignalHistory()]);
        if (!cancelled) {
          setError(null);
          setMarket(nextMarket);
          setSignal(nextSignal);
          setHistory(nextHistory);
          void saveSignalSnapshot(nextSignal);
        }
      } catch (nextError) {
        if (!cancelled) {
          setError(nextError instanceof Error ? nextError.message : "Unable to load backend data");
        }
      }
    };

    load().catch(console.error);
    const refreshId = window.setInterval(() => load().catch(console.error), MARKET_REFRESH_MS);

    return () => {
      cancelled = true;
      window.clearInterval(refreshId);
    };
  }, []);

  const candles = market?.candles?.["30m"] ?? [];
  return (
    <main className="layout">
      <section className="workspace">
        <div className="topline">
          <div><span className="label">BOOM1000 live price</span><h1>{market?.lastPrice?.toFixed(2) ?? "Waiting for live ticks"}</h1></div>
          <div className="trend-row">{Object.entries(market?.trend ?? {}).map(([tf, trend]) => <span key={tf}>{tf}: {trend}</span>)}</div>
        </div>
        {error && (
          <div className="warning-box">
            Backend unavailable at {API_BASE}. Set `VITE_API_BASE_URL` in Vercel to your hosted backend URL. Details: {error}
          </div>
        )}
        <MarketChart candles={candles} />
        <section className="zone-grid">
          {[...(market?.supportResistance ?? []), ...(market?.demandSupply ?? [])].slice(0, 8).map((zone) => (
            <div className="zone" key={zone.id}>
              <b>{zone.type}</b><span>{zone.low.toFixed(2)} - {zone.high.toFixed(2)}</span><em>{Math.round(zone.score)} score {zone.broken ? "broken" : "active"}</em>
            </div>
          ))}
        </section>
        <section className="panel history">
          <h2>Latest Signal History</h2>
          {history.slice(0, 8).map((item, index) => (
            <div className="history-row" key={`${item.createdAt ?? index}`}>
              <b>{item.recommended_action.toUpperCase()}</b>
              <span>Buy {item.buy_probability}% / Sell {item.sell_probability}%</span>
              <em>{formatTime(item.createdAt)}</em>
            </div>
          ))}
        </section>
      </section>
      <SignalCard signal={signal} />
    </main>
  );
}

function formatTime(timestamp?: number) {
  if (!timestamp) return "n/a";
  return new Date(timestamp).toLocaleTimeString();
}
