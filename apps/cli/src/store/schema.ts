export const SCHEMA_VERSION = 1;

export const SCHEMA = `
create table if not exists pages (
  id text primary key,
  url text not null unique,
  host text not null,
  status text not null default 'active',
  monitor_count integer not null default 0,
  max_interval_sec integer,
  next_check_at integer not null,
  lease_until integer,
  etag text,
  last_modified text,
  fingerprint text,
  blocks text,
  noise text not null default '{}',
  observations text not null default '[]',
  change_rate real,
  consecutive_failures integer not null default 0,
  last_checked_at integer,
  last_changed_at integer,
  last_error text,
  created_at integer not null
);

create index if not exists pages_due_idx on pages (next_check_at) where status = 'active' and monitor_count > 0;

create table if not exists monitors (
  id text primary key,
  page_id text not null references pages (id),
  goal text not null,
  goal_spec text not null,
  goal_hash text not null,
  webhook_url text,
  webhook_secret text not null,
  max_interval_sec integer,
  status text not null default 'active',
  created_at integer not null,
  updated_at integer not null
);

create index if not exists monitors_page_idx on monitors (page_id, status);

create table if not exists events (
  seq integer primary key autoincrement,
  id text not null unique,
  monitor_id text not null,
  page_id text not null,
  url text not null,
  summary text not null,
  importance text not null,
  confidence real not null,
  stage text not null,
  changes text not null,
  detected_at integer not null
);

create index if not exists events_monitor_idx on events (monitor_id, seq);

create table if not exists verdicts (
  key text primary key,
  verdict text not null,
  created_at integer not null
);

create table if not exists stats (
  day text not null,
  metric text not null,
  value integer not null default 0,
  primary key (day, metric)
);
`;
