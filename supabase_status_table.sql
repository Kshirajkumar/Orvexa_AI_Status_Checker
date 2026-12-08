-- Run this SQL once in your main Supabase SQL Editor (Orvexa_AI main database)
create table if not exists public.status_probe_logs (
  id text primary key,
  checked_at timestamptz not null default now(),
  endpoint_id text not null,
  endpoint_name text not null,
  target_url text not null,
  resolved_url text not null,
  ok boolean not null,
  status_code integer,
  latency_ms integer not null,
  cold_start_detected boolean not null default false,
  response_preview text not null default '',
  error text,
  trigger_source text not null default 'interval'
);

create index if not exists idx_status_probe_logs_checked_at
  on public.status_probe_logs (checked_at desc);

create index if not exists idx_status_probe_logs_endpoint_checked
  on public.status_probe_logs (endpoint_id, checked_at desc);

-- Restrict direct public/anon access; only the backend server key can read & insert
alter table public.status_probe_logs enable row level security;
