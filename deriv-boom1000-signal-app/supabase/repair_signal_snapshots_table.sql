do $$
begin
  drop table if exists public.signal_snapshots_backup;

  if exists (
    select 1
    from information_schema.tables
    where table_schema = 'public'
      and table_name = 'signal_snapshots'
  ) then
    alter table public.signal_snapshots
      rename to signal_snapshots_backup;
  end if;
end $$;

create table public.signal_snapshots (
  id uuid primary key default gen_random_uuid(),
  symbol text not null,
  recommended_action text not null check (recommended_action in ('buy', 'sell', 'wait')),
  buy_probability numeric not null,
  sell_probability numeric not null,
  confidence_level text not null,
  higher_timeframe_bias_12h text,
  main_bias_4h text,
  entry_timeframe_30m text,
  suggested_trade_window text,
  entry_reason jsonb not null default '[]'::jsonb,
  invalid_if jsonb not null default '[]'::jsonb,
  risk_notes jsonb not null default '[]'::jsonb,
  paper_trading_only boolean not null default true,
  source_created_at timestamptz not null default now(),
  raw_signal jsonb not null default '{}'::jsonb,
  inserted_at timestamptz not null default now(),
  unique (symbol, source_created_at)
);

alter table public.signal_snapshots enable row level security;

create policy "signal snapshots are readable"
on public.signal_snapshots
for select
to anon
using (true);

create policy "signal snapshots can be inserted by the app"
on public.signal_snapshots
for insert
to anon
with check (paper_trading_only = true);

insert into public.signal_snapshots (
  symbol,
  recommended_action,
  buy_probability,
  sell_probability,
  confidence_level
) values (
  'BOOM1000',
  'wait',
  42,
  38,
  'low'
);
