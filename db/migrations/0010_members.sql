-- Customer members: dedicated accounts with 30-day rolling sessions, isolated from Better Auth staff accounts.
-- Never attach jaimini.audit() to jaimini.members so password_hash is never copied into audit_log;
-- admin actions log explicitly via jaimini.log_event(...).

create table jaimini.members (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  email text not null unique check (email = lower(email) and length(email) <= 254),
  phone text not null check (length(phone) between 7 and 20),
  phone_normalized text not null unique check (phone_normalized ~ '^[0-9]{7,15}$'),
  address text check (length(address) <= 300),
  password_hash text not null,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_login_at timestamptz,
  last_seen_at timestamptz
);

create trigger members_touch before update on jaimini.members
  for each row execute function jaimini.touch_updated_at();

create index members_search_trgm on jaimini.members
  using gin ((name || ' ' || email || ' ' || phone || ' ' || phone_normalized || ' ' || coalesce(address, '')) extensions.gin_trgm_ops);
create index members_created_idx on jaimini.members (created_at desc);
create index members_last_seen_idx on jaimini.members (last_seen_at desc nulls last);
create index members_name_idx on jaimini.members (lower(name));
create index members_active_idx on jaimini.members (active);

create table jaimini.member_sessions (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references jaimini.members (id) on delete cascade,
  token_hash text not null unique,
  expires_at timestamptz not null,
  last_seen_at timestamptz not null default now(),
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now()
);

create index member_sessions_member_idx on jaimini.member_sessions (member_id);
create index member_sessions_expires_idx on jaimini.member_sessions (expires_at);

create table jaimini.member_password_resets (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references jaimini.members (id) on delete cascade,
  token_hash text not null unique,
  created_by uuid references jaimini.users (id) on delete set null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index member_password_resets_member_idx on jaimini.member_password_resets (member_id);
