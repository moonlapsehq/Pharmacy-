-- Schema `jaimini` and its own login role. Nothing here is visible to other apps on the
-- same Supabase, and this app's role can see nothing outside `jaimini`.
create schema if not exists jaimini;
revoke all on schema jaimini from public;

do $$
begin
  if not exists (select from pg_roles where rolname = 'jaimini_app') then
    create role jaimini_app login noinherit nosuperuser nocreatedb nocreaterole noreplication nobypassrls connection limit 30;
  end if;
end $$;

alter role jaimini_app set search_path = jaimini;
alter role jaimini_app set statement_timeout = '15s';
alter role jaimini_app set idle_in_transaction_session_timeout = '30s';

-- Applied migrations (admin only).
create table jaimini.schema_migrations (
  name text primary key,
  applied_at timestamptz not null default now()
);

-- Change history. Filled by triggers (security definer), so app code cannot skip or edit it.
-- The app sets who is acting per transaction:  set local jaimini.actor_id = '<user id>'
create table jaimini.audit_log (
  id bigint generated always as identity primary key,
  at timestamptz not null default now(),
  actor_id text,
  actor_role text,
  action text not null,       -- INSERT / UPDATE / DELETE, or an app event like 'rx.file.view'
  table_name text,
  row_id text,
  before jsonb,
  after jsonb,
  ip text
);
create index audit_log_at_idx on jaimini.audit_log (at desc);
create index audit_log_row_idx on jaimini.audit_log (table_name, row_id);

create function jaimini.audit_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  old_row jsonb := case when tg_op in ('UPDATE', 'DELETE') then to_jsonb(old) end;
  new_row jsonb := case when tg_op in ('INSERT', 'UPDATE') then to_jsonb(new) end;
begin
  if tg_op = 'UPDATE' and old_row = new_row then
    return null;
  end if;
  insert into jaimini.audit_log (actor_id, actor_role, action, table_name, row_id, before, after, ip)
  values (
    nullif(current_setting('jaimini.actor_id', true), ''),
    nullif(current_setting('jaimini.actor_role', true), ''),
    tg_op,
    tg_table_name,
    coalesce(new_row, old_row) ->> 'id',
    old_row,
    new_row,
    nullif(current_setting('jaimini.ip', true), '')
  );
  return null;
end $$;

-- App events that are not table changes (prescription file opened, sign-in failed, ...).
create function jaimini.log_event(p_action text, p_table text default null, p_row text default null, p_detail jsonb default null)
returns void
language sql security definer set search_path = '' as $$
  insert into jaimini.audit_log (actor_id, actor_role, action, table_name, row_id, after, ip)
  values (
    nullif(current_setting('jaimini.actor_id', true), ''),
    nullif(current_setting('jaimini.actor_role', true), ''),
    p_action, p_table, p_row, p_detail,
    nullif(current_setting('jaimini.ip', true), '')
  );
$$;

-- Later migrations call:  select jaimini.audit('jaimini.products');
create function jaimini.audit(tbl regclass) returns void
language plpgsql as $$
begin
  execute format('drop trigger if exists audit on %s', tbl);
  execute format('create trigger audit after insert or update or delete on %s for each row execute function jaimini.audit_trigger()', tbl);
end $$;

create function jaimini.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;
