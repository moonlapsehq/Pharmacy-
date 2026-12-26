-- Lucky Draw: signed-in members spin a wheel once every 24 hours. Rewards are money, so the
-- database itself decides and guards everything; the app (jaimini_app) can only ask for a spin
-- and mark a won reward used on one of the member's own orders (see grants.sql):
--   * the prize is drawn HERE, with the server's strong random generator (gen_random_uuid);
--   * one spin per member per 24 hours, even with many requests at once (member row lock);
--   * a reward is used at most once, only before it expires, only on that member's order,
--     and can never be "un-used"; prize, amount and times can never be changed.

-- The owner's on/off switch. Off until the owner turns it on in the dashboard.
alter table jaimini.settings add column lucky_draw_enabled boolean not null default false;

create table jaimini.member_spins (
  id uuid primary key default gen_random_uuid(),
  member_id uuid not null references jaimini.members (id) on delete cascade,
  prize text not null check (prize in ('try_again', 'rs10', 'rs20', 'rs50', 'rs100', 'free_delivery')),
  amount numeric(10, 2) not null default 0 check (amount in (0, 10, 20, 50, 100)),
  spun_at timestamptz not null default now(),
  expires_at timestamptz,
  used_at timestamptz,
  used_order_id uuid unique references jaimini.member_orders (id) on delete set null,
  check ((prize = 'try_again') = (expires_at is null)),
  check (prize <> 'try_again' or used_at is null),
  check (used_order_id is null or used_at is not null)
);

create index member_spins_member_spun_idx on jaimini.member_spins (member_id, spun_at desc);
create index member_spins_spun_idx on jaimini.member_spins (spun_at desc);

-- 0–99, uniform, from the strong random generator behind gen_random_uuid (the first 8 hex
-- digits of a v4 UUID are random; 2^32 mod 100 leaves a bias below one in 40 million).
create function jaimini.lucky_draw_roll() returns integer
language sql volatile as $$
  select (('x' || substr(gen_random_uuid()::text, 1, 8))::bit(32)::bigint % 100)::integer
$$;

-- The client's table: Try Again 40%, Rs 10 25%, Rs 20 15%, Rs 50 10%, Rs 100 5%, Free Delivery 5%.
create function jaimini.lucky_draw_prize(roll integer) returns text
language sql immutable as $$
  select case
    when roll < 40 then 'try_again'
    when roll < 65 then 'rs10'
    when roll < 80 then 'rs20'
    when roll < 90 then 'rs50'
    when roll < 95 then 'rs100'
    else 'free_delivery'
  end
$$;

create function jaimini.member_spin_draw() returns trigger
language plpgsql as $$
declare
  last_spin timestamptz;
begin
  if not coalesce((select lucky_draw_enabled from jaimini.settings where id), false) then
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
  -- Whatever the caller sent, the prize and times are set here.
  new.id := gen_random_uuid();
  new.prize := jaimini.lucky_draw_prize(jaimini.lucky_draw_roll());
  new.amount := case new.prize when 'rs10' then 10 when 'rs20' then 20 when 'rs50' then 50 when 'rs100' then 100 else 0 end;
  new.spun_at := now();
  new.expires_at := case when new.prize = 'try_again' then null else now() + interval '24 hours' end;
  new.used_at := null;
  new.used_order_id := null;
  return new;
end $$;

create trigger member_spins_draw before insert on jaimini.member_spins
  for each row execute function jaimini.member_spin_draw();

create function jaimini.member_spin_guard() returns trigger
language plpgsql as $$
begin
  if new.member_id <> old.member_id or new.prize <> old.prize or new.amount <> old.amount
     or new.spun_at <> old.spun_at or new.expires_at is distinct from old.expires_at then
    raise exception 'A spin can not be changed.' using errcode = 'LD004';
  end if;
  -- Only one change is allowed, once: unused -> used on an order. (The order being deleted
  -- later sets used_order_id to null by itself; used_at stays.)
  if old.used_at is not null then
    if new.used_at is distinct from old.used_at or (new.used_order_id is not null and new.used_order_id is distinct from old.used_order_id) then
      raise exception 'This reward is already used.' using errcode = 'LD005';
    end if;
    return new;
  end if;
  if new.used_at is null then
    return new;
  end if;
  if old.expires_at is null or old.expires_at <= now() then
    raise exception 'This reward has expired.' using errcode = 'LD006';
  end if;
  if new.used_order_id is null
     or not exists (select 1 from jaimini.member_orders o where o.id = new.used_order_id and o.member_id = old.member_id) then
    raise exception 'A reward is used on the member''s own order.' using errcode = 'LD007';
  end if;
  new.used_at := now();
  return new;
end $$;

create trigger member_spins_guard before update on jaimini.member_spins
  for each row execute function jaimini.member_spin_guard();

-- What the reward did on the order: its prize, its value, and what came off the total
-- (0 while some prices are still to be confirmed on WhatsApp: staff take it off then).
alter table jaimini.member_orders
  add column reward_prize text check (reward_prize in ('rs10', 'rs20', 'rs50', 'rs100', 'free_delivery')),
  add column reward_amount numeric(10, 2) not null default 0 check (reward_amount >= 0 and reward_amount <= 100),
  add column reward_discount numeric(10, 2) not null default 0 check (reward_discount >= 0 and reward_discount <= reward_amount),
  add constraint member_orders_reward_check check (reward_prize is not null or (reward_amount = 0 and reward_discount = 0));
