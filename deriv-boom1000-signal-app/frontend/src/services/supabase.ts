import { createClient } from "@supabase/supabase-js";
import type { TradingSignal } from "./api";

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL ?? import.meta.env.NEXT_PUBLIC_SUPABASE_URL;
const supabasePublishableKey =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ?? import.meta.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

export const isSupabaseConfigured = Boolean(supabaseUrl && supabasePublishableKey);

export const supabase = isSupabaseConfigured ? createClient(supabaseUrl, supabasePublishableKey) : null;

export async function saveSignalSnapshot(signal: TradingSignal | null): Promise<void> {
  if (!supabase || !signal) return;

  const payload = {
    symbol: signal.symbol,
    recommended_action: signal.recommended_action,
    buy_probability: signal.buy_probability,
    sell_probability: signal.sell_probability,
    confidence_level: signal.confidence_level,
    higher_timeframe_bias_12h: signal.higher_timeframe_bias_12h,
    main_bias_4h: signal.main_bias_4h,
    entry_timeframe_30m: signal.entry_timeframe_30m,
    suggested_trade_window: signal.suggested_trade_window,
    entry_reason: signal.entry_reason,
    invalid_if: signal.invalid_if,
    risk_notes: signal.risk_notes,
    paper_trading_only: signal.paper_trading_only,
    source_created_at: new Date(signal.createdAt).toISOString(),
    raw_signal: signal,
  };

  const { error } = await supabase.from("signal_snapshots").upsert(payload, {
    onConflict: "symbol,source_created_at",
    ignoreDuplicates: true,
  });

  if (error) {
    console.warn("Supabase signal snapshot was not saved", error.message);
  }
}
