alter table public.signal_snapshots
  alter column source_created_at set default now(),
  alter column raw_signal set default '{}'::jsonb;
