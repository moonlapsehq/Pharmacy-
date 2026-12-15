-- Login tables used by Better Auth (users, sessions, password accounts, 2FA, rate limits),
-- plus one-time staff invite links. Owned by this app only: no Supabase Auth.

create table jaimini.users (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 120),
  email text not null unique check (email = lower(email) and length(email) <= 254),
  email_verified boolean not null default false,
  image text,
  role text not null default 'customer' check (role in ('customer', 'staff', 'pharmacist', 'owner')),
  banned boolean not null default false,
  two_factor_enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table jaimini.sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references jaimini.users (id) on delete cascade,
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index sessions_user_id_idx on jaimini.sessions (user_id);

-- provider_id 'credential' rows hold the scrypt password hash.
create table jaimini.accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references jaimini.users (id) on delete cascade,
  account_id text not null,
  provider_id text not null,
  password text,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (provider_id, account_id)
);
create index accounts_user_id_idx on jaimini.accounts (user_id);

create table jaimini.verifications (
  id uuid primary key default gen_random_uuid(),
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index verifications_identifier_idx on jaimini.verifications (identifier);

create table jaimini.two_factors (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references jaimini.users (id) on delete cascade,
  secret text not null,
  backup_codes text not null,
  verified boolean not null default true,
  failed_verification_count integer not null default 0,
  locked_until timestamptz
);
create index two_factors_user_id_idx on jaimini.two_factors (user_id);

create table jaimini.rate_limits (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  count integer not null,
  last_request bigint not null
);

-- One-time "set your password" links for staff. Only the SHA-256 of the token is stored.
create table jaimini.staff_invites (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references jaimini.users (id) on delete cascade,
  token_hash text not null unique,
  created_by uuid references jaimini.users (id) on delete set null,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index staff_invites_user_id_idx on jaimini.staff_invites (user_id);

create trigger touch before update on jaimini.users for each row execute function jaimini.touch_updated_at();

-- Who changed roles, deactivated staff, etc. (no secrets live in these two tables).
select jaimini.audit('jaimini.users');
select jaimini.audit('jaimini.staff_invites');
