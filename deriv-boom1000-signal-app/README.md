# Deriv BOOM1000 Signal App

Production-oriented proof of concept for BOOM1000 market analysis using Deriv WebSocket market data. V1 is signal-only and paper-trading/read-only: it does not place real-money trades and does not claim guaranteed profit. Probabilities are weighted confluence/model estimates, not guarantees.

## Stack

- Backend: Node.js, TypeScript, Fastify, `ws`, SQLite
- Frontend: React, Vite, Lightweight Charts
- Optional ML service: FastAPI, scikit-learn baseline
- Integrations: n8n webhook/API endpoints and OpenClaw-friendly npm commands

## Setup

```bash
cp .env.example .env
cd backend
npm install
npm run dev
```

In another terminal:

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

Live Deriv streaming is disabled by default. Set `ENABLE_LIVE_DERIV=true` in `.env` to subscribe to:

```json
{ "ticks": "BOOM1000", "subscribe": 1, "req_id": 1 }
```

## API

- `GET /signal/latest`
- `GET /signal/history`
- `GET /api/latest-signal`
- `GET /api/market-state`
- `POST /api/backtest`
- `POST /webhook/signal`
- `POST /openclaw/read` with `{ "action": "latest_signal" | "signal_history" | "market_state" | "agent_logs" }`

## Strategy Flow

The engine analyses 12H first for higher-timeframe bias, then 4H for the main market structure, then waits for 30M decision timing. The default output is `wait` unless weighted confluence reaches at least 60% and bullish/bearish scores are not too close.

Weights:

- 12H bias aligned: 15
- 4H trend aligned: 25
- 30M structure aligned: 20
- Demand/supply zone: 15
- Support/resistance confirmation: 10
- Trendline confirmation: 5
- Momentum confirmation: 10

## CLI / OpenClaw

```bash
cd backend
npm run signal
npm run explain-latest-signal
npm run backtest -- 5000
```

Example OpenClaw prompts:

- What is the latest BOOM1000 signal?
- Explain why the system says WAIT.
- Run backtest for the last 7 days.

## ML Service

The ML service confirms signals; it does not replace the rule engine. The recommended Hugging Face option is `amazon/chronos-2`, a zero-shot time-series forecasting model. Hugging Face currently does not deploy it through an Inference Provider, so local use requires the Python `chronos-forecasting` package and enough CPU/GPU capacity. If Chronos-2 is not enabled, the service uses a deterministic drift/volatility fallback instead of random probabilities.

```bash
cd ml-service
pip install -r requirements.txt
uvicorn app.main:app --host 0.0.0.0 --port 8000
python app/train.py --csv candles.csv --model models/boom1000_rf.joblib
python app/backtest_model.py --csv candles.csv --model models/boom1000_rf.joblib
```

To try Chronos-2 locally:

```bash
py -3.11 -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
pip install -r requirements-chronos.txt
set HF_FORECAST_PROVIDER=chronos2
set HF_FORECAST_MODEL=amazon/chronos-2
set HF_DEVICE_MAP=cpu
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

The backend calls `POST /forecast` every `ML_REFRESH_MS` milliseconds when `ML_SERVICE_ENABLED=true`. If the model agrees with the rule engine, the score can receive a small confirmation boost. If the model confidently disagrees, the app returns `wait`.

## Train Your Own Strategy Model

Export stored BOOM1000 candles and train the XGBoost strategy classifier:

```bash
cd backend
npm run export-candles -- 30m ../ml-service/data/BOOM1000_30m.csv

cd ../ml-service
python -m app.train --csv data/BOOM1000_30m.csv --model models/boom1000_xgb.joblib
```

The model is trained on forward ATR labels:

- `BUY` if price reaches upside target before downside invalidation
- `SELL` if price reaches downside target before upside invalidation
- `NO_TRADE` otherwise

Current small-data runs are experimental. Treat weak precision/recall as a reason to keep the rule engine dominant and collect more historical data.

Use walk-forward evaluation and focus on BUY precision, SELL precision, false signal rate, win rate, average risk/reward, and drawdown. Do not rely on accuracy alone.

## Backtest

The backend replay engine uses the same signal engine used by live mode and reports win rate, average win/loss, profit factor, max drawdown, trade count, buy/sell/no-trade distribution, performance by timeframe, and performance by confidence level:

```bash
curl -X POST http://localhost:4000/api/backtest -H "Content-Type: application/json" -d "{\"lookbackTicks\":5000}"
```

## Docker

```bash
cp .env.example .env
docker compose up
```

## Vercel

Vercel should host the React dashboard only. Keep the backend Deriv WebSocket service and optional ML service on a persistent host such as Railway, Render, Fly.io, or a VPS.

If deploying from the repository root, the included root `vercel.json` builds `deriv-boom1000-signal-app/frontend`. If you configure Vercel manually, use:

- Root Directory: `deriv-boom1000-signal-app/frontend`
- Build Command: `npm run build`
- Output Directory: `dist`

Set these Vercel environment variables:

```bash
VITE_API_BASE_URL=https://forecast-wq28.onrender.com
VITE_SUPABASE_URL=https://unwwxpovznnbdfkbcwph.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your_publishable_key
```

The app also accepts `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, but `VITE_*` is the native Vite convention.

## Render Backend

For Render, do not set the root directory to `/backend`; this repository is a monorepo and the backend is under `deriv-boom1000-signal-app/backend`.

Use either the included `render.yaml` blueprint, or configure the service manually:

- Runtime: Docker
- Root Directory: leave blank
- Dockerfile Path: `./Dockerfile.backend`
- Health/API check: `https://your-render-service.onrender.com/api/market-state`

Required environment variables:

```bash
DERIV_WS_ENDPOINT=wss://api.derivws.com/trading/v1/options/ws/public
DERIV_SYMBOL=BOOM1000
BACKEND_HOST=0.0.0.0
BACKEND_PORT=4000
DATABASE_PATH=/tmp/boom1000.sqlite
ENABLE_LIVE_DERIV=true
ML_SERVICE_ENABLED=false
ANALYSIS_REFRESH_MS=30000
ML_REFRESH_MS=30000
MAX_RISK_PER_TRADE_PERCENT=1
```

The Docker image also sets safe production defaults for the required backend variables. Render environment variables still override those defaults when set in the dashboard.

After Render gives you a backend URL, set Vercel:

```bash
VITE_API_BASE_URL=https://forecast-wq28.onrender.com
```

## Supabase

Run `supabase/signal_snapshots.sql` in the Supabase SQL editor to create the optional `signal_snapshots` table. The frontend will attempt to save latest signal snapshots when Supabase env vars are present. If the table is missing or RLS blocks inserts, the dashboard continues to work and logs a warning in the browser console.

For a sample row, prefer running `supabase/seed_signal_snapshot.sql` in the SQL editor. If using the Supabase CSV import UI, first run `supabase/relax_signal_snapshots_defaults.sql`, then import `supabase/signal_snapshots_import_minimal.csv`. `signal_snapshots_schema.csv` is documentation only and cannot be imported into the table.

## Safety

- Signal-only mode first
- No automatic real-money execution in v1
- Low confidence defaults to WAIT
- Poor risk/reward defaults to WAIT
- Timeframe disagreement defaults to WAIT
- Every signal includes reasons and a risk warning
