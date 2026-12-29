-- Lucky Draw prizes the owner edits in the dashboard: each prize's chance (whole %, all six add
-- up to exactly 100) and, for the four money prizes, its amount (Rs 1–1,000). 0% switches a prize
-- off. Kept on the settings row so one save is one change in the Activity log. The draw still
-- happens in the database (member_spin_draw below) and reads these numbers at the moment of a spin;
-- spins already made keep the amount they were drawn with.

create function jaimini.lucky_draw_prizes_ok(p jsonb) returns boolean
language sql immutable as $$
  select coalesce(
    jsonb_typeof(p) = 'object'
    and (select array_agg(k collate "C" order by k collate "C") from jsonb_object_keys(p) k)
        = array['free_delivery', 'rs10', 'rs100', 'rs20', 'rs50', 'try_again']::text[]
    and (select bool_and(
          jsonb_typeof(v) = 'object'
          and jsonb_typeof(v -> 'chance') = 'number'
          and (v ->> 'chance')::numeric between 0 and 100
          and (v ->> 'chance')::numeric = trunc((v ->> 'chance')::numeric)
          and case when k like 'rs%' then
                (select count(*) from jsonb_object_keys(v)) = 2
                and jsonb_typeof(v -> 'amount') = 'number'
                and (v ->> 'amount')::numeric between 1 and 1000
                and (v ->> 'amount')::numeric = trunc((v ->> 'amount')::numeric)
              else (select count(*) from jsonb_object_keys(v)) = 1 end)
        from jsonb_each(p) e (k, v))
    and (select sum((v ->> 'chance')::numeric) from jsonb_each(p) e (k, v)) = 100,
  false)
$$;

alter table jaimini.settings
  add column lucky_draw_prizes jsonb not null
    default '{"try_again": {"chance": 40}, "rs10": {"chance": 25, "amount": 10}, "rs20": {"chance": 15, "amount": 20}, "rs50": {"chance": 10, "amount": 50}, "rs100": {"chance": 5, "amount": 100}, "free_delivery": {"chance": 5}}'
    constraint settings_lucky_draw_prizes_check check (jaimini.lucky_draw_prizes_ok(lucky_draw_prizes));

-- The prize for a roll of 0–99: the chances laid end to end in a fixed order. A 0% prize takes
-- no room, so it can never come up.
create function jaimini.lucky_draw_pick(roll integer, prizes jsonb) returns text
language sql immutable as $$
  select k from (
    select k, ord, sum((prizes -> k ->> 'chance')::numeric) over (order by ord) as edge
    from unnest(array['try_again', 'rs10', 'rs20', 'rs50', 'rs100', 'free_delivery']) with ordinality u (k, ord)
  ) s
  where roll < edge
  order by ord
  limit 1
$$;

create or replace function jaimini.member_spin_draw() returns trigger
language plpgsql as $$
declare
  last_spin timestamptz;
  on_now boolean;
  prizes jsonb;
begin
  select lucky_draw_enabled, lucky_draw_prizes into on_now, prizes from jaimini.settings where id;
  if not coalesce(on_now, false) then
    raise exception 'The lucky draw is paused.' using errcode = 'LD001';
  end if;
  -- Locks the member: a second spin request waits here, then sees the first spin below.
  perform 1 from jaimini.members where id = new.member_id and active for update;
  if not found then
    raise exception 'Member not active.' using errcode = 'LD003';
  end if;
  select max(spun_at) into last_spin from jaimini.member_spins where member_id = new.member_id;
  if last_spin is not null and last_spin > now() - interval '24 hours' then
    raise exception 'One spin every 24 hours.' using errcode = 'LD002';
  end if;
  -- Whatever the caller sent, the prize, amount and times are set here.
  new.id := gen_random_uuid();
  new.prize := jaimini.lucky_draw_pick(jaimini.lucky_draw_roll(), prizes);
  new.amount := coalesce((prizes -> new.prize ->> 'amount')::numeric, 0);
  new.spun_at := now();
  new.expires_at := case when new.prize = 'try_again' then null else now() + interval '24 hours' end;
  new.used_at := null;
  new.used_order_id := null;
  return new;
end $$;

drop function jaimini.lucky_draw_prize(integer);

-- Amounts are no longer fixed at 10/20/50/100: a money prize is Rs 1–1,000, the others are 0.
alter table jaimini.member_spins drop constraint member_spins_amount_check;
alter table jaimini.member_spins add constraint member_spins_amount_check
  check (amount >= 0 and amount <= 1000 and (amount > 0) = (prize like 'rs%'));
alter table jaimini.member_orders drop constraint member_orders_reward_amount_check;
alter table jaimini.member_orders add constraint member_orders_reward_amount_check
  check (reward_amount >= 0 and reward_amount <= 1000);
