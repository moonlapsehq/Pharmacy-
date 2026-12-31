-- Re-applied after every migration run, so new tables get the same rules automatically.
grant usage on schema jaimini to jaimini_app;

-- Nobody but jaimini_app (and the admin running migrations) touches this schema.
revoke all on all tables in schema jaimini from public, anon, authenticated, service_role;
revoke all on all sequences in schema jaimini from public, anon, authenticated, service_role;
revoke all on all functions in schema jaimini from public, anon, authenticated, service_role;

grant select, insert, update, delete on all tables in schema jaimini to jaimini_app;
grant usage, select on all sequences in schema jaimini to jaimini_app;

-- Audit log: read-only for the app; only the triggers / log_event write to it.
revoke insert, update, delete, truncate on jaimini.audit_log from jaimini_app;
revoke all on jaimini.schema_migrations from jaimini_app;
grant execute on function jaimini.log_event(text, text, text, jsonb) to jaimini_app;

-- Second lock: row level security on every table, open only to jaimini_app.
-- Even if someone later exposes the schema through Supabase's REST API, anon/authenticated get nothing.
do $$
declare t record;
begin
  for t in select c.oid::regclass as tbl, c.relname from pg_class c
           join pg_namespace n on n.oid = c.relnamespace
           where n.nspname = 'jaimini' and c.relkind = 'r' loop
    execute format('alter table %s enable row level security', t.tbl);
    if t.relname = 'schema_migrations' then
      continue;
    end if;
    if not exists (select from pg_policies where schemaname = 'jaimini' and tablename = t.relname and policyname = 'jaimini_app_access') then
      if t.relname = 'audit_log' then
        execute format('create policy jaimini_app_access on %s for select to jaimini_app using (true)', t.tbl);
      else
        execute format('create policy jaimini_app_access on %s for all to jaimini_app using (true) with check (true)', t.tbl);
      end if;
    end if;
  end loop;
end $$;

-- Lucky Draw spins are money: the app may only ask for a spin (member_id; the database draws the
-- prize) and mark a won reward used. It can't write a prize, an amount or a time, and can't
-- delete a spin. (0016_lucky_draw.sql guards the rest.)
revoke insert, update, delete, truncate on jaimini.member_spins from jaimini_app;
grant insert (member_id) on jaimini.member_spins to jaimini_app;
grant update (used_at, used_order_id) on jaimini.member_spins to jaimini_app;
-- The draw trigger runs as the app and calls these; they only roll a number and look up its
-- prize. The settings check calls lucky_draw_prizes_ok when the owner saves the prizes.
grant execute on function jaimini.lucky_draw_roll(), jaimini.lucky_draw_pick(integer, jsonb), jaimini.lucky_draw_prizes_ok(jsonb) to jaimini_app;

-- Coupon uses are money too: the app may only add one (0019_coupons.sql checks it), never change
-- or delete one. Cancelling the order gives the coupon back by itself.
revoke insert, update, delete, truncate on jaimini.coupon_uses from jaimini_app;
grant insert (coupon_id, member_id, order_id) on jaimini.coupon_uses to jaimini_app;
grant execute on function jaimini.phone_key(text), jaimini.customer_orders(uuid, text, uuid), jaimini.coupon_problem(uuid, uuid, text, uuid) to jaimini_app;
