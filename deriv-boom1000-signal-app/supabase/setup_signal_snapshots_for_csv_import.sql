alter table public.signal_snapshots
  alter column source_created_at set default now(),
  alter column raw_signal set default '{}'::jsonb;

alter table public.signal_snapshots enable row level security;

drop policy if exists "signal snapshots are readable" on public.signal_snapshots;
create policy "signal snapshots are readable"
on public.signal_snapshots
for select
to anon
using (true);

drop policy if exists "signal snapshots can be inserted by the app" on public.signal_snapshots;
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
) on conflict (symbol, source_created_at) do nothing;
