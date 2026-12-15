begin;

create schema if not exists taxidock;
revoke all on schema taxidock from public, anon, authenticated;
grant usage on schema taxidock to service_role;

create table taxidock.passenger_sessions (
  id uuid primary key default gen_random_uuid(),
  driver_id uuid not null references auth.users (id) on delete cascade,
  invite_sha256 bytea not null unique check (octet_length(invite_sha256) = 32),
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  closed_at timestamptz,
  check (expires_at > created_at and expires_at <= created_at + interval '2 hours')
);

create table taxidock.passenger_requests (
  id bigint generated always as identity primary key,
  session_id uuid not null references taxidock.passenger_sessions (id) on delete cascade,
  kind text not null check (kind in ('destination', 'message', 'temperature', 'music', 'feedback')),
  language text not null check (language in ('sq', 'en', 'it', 'de', 'fr', 'es', 'el')),
  body text not null check (char_length(body) between 1 and 400),
  created_at timestamptz not null default now()
);

create index passenger_requests_session on taxidock.passenger_requests (session_id, id);
create index passenger_sessions_expiry on taxidock.passenger_sessions (expires_at);

-- A trusted endpoint must consume these counters atomically before accepting writes.
create table taxidock.rate_buckets (
  scope text not null check (scope in ('invite', 'driver', 'network', 'global')),
  bucket_key text not null,
  window_start timestamptz not null,
  hits integer not null check (hits > 0),
  primary key (scope, bucket_key, window_start)
);

alter table taxidock.passenger_sessions enable row level security;
alter table taxidock.passenger_requests enable row level security;
alter table taxidock.rate_buckets enable row level security;
revoke all on all tables in schema taxidock from public, anon, authenticated;
grant select, insert, update, delete on all tables in schema taxidock to service_role;
grant usage, select on all sequences in schema taxidock to service_role;

commit;
