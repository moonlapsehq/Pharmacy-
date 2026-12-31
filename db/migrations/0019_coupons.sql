-- Coupon codes the owner makes in the dashboard. A coupon is money, so the database itself guards
-- every use (coupon_use_check below), whatever the app sends:
--   * only a coupon that is on, inside its dates and not used up;
--   * once per customer, by account AND by phone number, even with two orders at the same moment;
--   * a first-time coupon only on a customer's first order (cancelled orders don't count).
-- Cancelling an order gives its coupon back. An order keeps its own copy of the coupon, so editing
-- the coupon later never changes an old order.

create table jaimini.coupons (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 60),
  -- Always capitals: customers may type it any way.
  code text not null unique check (code ~ '^[A-Z0-9]{3,20}$'),
  kind text not null check (kind in ('percent', 'amount')),
  value integer not null check (value between 1 and 100000),
  -- The most a % coupon can take off (null = no limit).
  max_discount integer check (max_discount between 1 and 100000),
  min_order integer check (min_order between 1 and 1000000),
  -- true: shown on the website. false: a private code, never sent to the website.
  is_public boolean not null default false,
  first_order_only boolean not null default false,
  active boolean not null default true,
  starts_at timestamptz,
  ends_at timestamptz,
  max_uses integer check (max_uses between 1 and 1000000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint coupons_percent_check check (kind = 'amount' or value <= 100),
  constraint coupons_cap_check check (kind = 'percent' or max_discount is null),
  constraint coupons_dates_check check (starts_at is null or ends_at is null or ends_at > starts_at)
);

create trigger coupons_touch before update on jaimini.coupons
  for each row execute function jaimini.touch_updated_at();
select jaimini.audit('jaimini.coupons');

-- One row per order that used a coupon. released_at: the order was cancelled, the use doesn't count.
create table jaimini.coupon_uses (
  id uuid primary key default gen_random_uuid(),
  coupon_id uuid not null references jaimini.coupons (id) on delete restrict,
  member_id uuid not null references jaimini.members (id) on delete cascade,
  order_id uuid not null unique references jaimini.member_orders (id) on delete cascade,
  used_at timestamptz not null default now(),
  released_at timestamptz
);
create unique index coupon_uses_once_idx on jaimini.coupon_uses (coupon_id, member_id) where released_at is null;
create index coupon_uses_member_idx on jaimini.coupon_uses (member_id);

alter table jaimini.member_orders
  add column coupon_code text,
  add column coupon_kind text check (coupon_kind in ('percent', 'amount')),
  add column coupon_value integer check (coupon_value > 0),
  add column coupon_max_discount integer check (coupon_max_discount > 0),
  -- What came off the total.
  add column coupon_discount numeric(10, 2) not null default 0 check (coupon_discount >= 0),
  -- Some items the coupon covers get their price on WhatsApp: staff take the rest off then.
  add column coupon_rest boolean not null default false,
  add constraint member_orders_coupon_check check (
    (coupon_code is null) = (coupon_kind is null) and (coupon_code is null) = (coupon_value is null)
    and (coupon_code is not null or (coupon_discount = 0 and coupon_max_discount is null and not coupon_rest))
  );

-- The last 10 digits, so 9800000000 and +977 980-0000000 are the same phone.
create function jaimini.phone_key(phone text) returns text
language sql immutable as $$ select nullif(right(regexp_replace(coalesce(phone, ''), '[^0-9]', '', 'g'), 10), '') $$;

-- The customer's other orders that count: same account, or same phone (the account's or the one
-- typed on the order), so a second account with the same phone is not a new customer.
-- (p_ names: a parameter called "phone" would silently mean the column.)
create function jaimini.customer_orders(p_member uuid, p_phone text, p_except uuid) returns setof uuid
language sql stable as $$
  select o.id
  from jaimini.member_orders o
  join jaimini.members m on m.id = o.member_id
  where o.status <> 'cancelled'
    and o.id is distinct from p_except
    and (o.member_id = p_member
      or jaimini.phone_key(o.customer_phone) in (jaimini.phone_key(p_phone), (select jaimini.phone_key(x.phone) from jaimini.members x where x.id = p_member))
      or jaimini.phone_key(m.phone) in (jaimini.phone_key(p_phone), (select jaimini.phone_key(x.phone) from jaimini.members x where x.id = p_member)))
$$;

-- Why this customer can't use this coupon now, or null when they can.
create function jaimini.coupon_problem(p_coupon uuid, p_member uuid, p_phone text, p_except uuid) returns text
language sql stable as $$
  select case
    when c.id is null or not c.active then 'off'
    when c.starts_at > now() then 'early'
    when c.ends_at <= now() then 'ended'
    when exists (select 1 from jaimini.coupon_uses u where u.coupon_id = c.id and u.released_at is null
      and u.order_id is distinct from p_except
      and (u.member_id = p_member or u.order_id in (select jaimini.customer_orders(p_member, p_phone, p_except)))) then 'used'
    when c.first_order_only and exists (select 1 from jaimini.customer_orders(p_member, p_phone, p_except)) then 'not_first'
    when c.max_uses is not null and (select count(*) from jaimini.coupon_uses u where u.coupon_id = c.id and u.released_at is null) >= c.max_uses then 'gone'
  end
  from (select 1) one left join jaimini.coupons c on c.id = p_coupon
$$;

create function jaimini.coupon_use_check() returns trigger
language plpgsql as $$
declare
  v_phone text;
  v_problem text;
begin
  -- Locks the customer, then the coupon: a second order at the same moment waits here and then
  -- sees the first one. (No key update: other tables may still point at these rows meanwhile.)
  perform 1 from jaimini.members where id = new.member_id for no key update;
  perform 1 from jaimini.coupons where id = new.coupon_id for no key update;
  select o.customer_phone into v_phone from jaimini.member_orders o
    where o.id = new.order_id and o.member_id = new.member_id and o.status = 'pending' and o.coupon_code is not null;
  if not found then
    raise exception 'A coupon is used on the member''s own new order.' using errcode = 'CP002';
  end if;
  v_problem := jaimini.coupon_problem(new.coupon_id, new.member_id, v_phone, new.order_id);
  if v_problem is not null then
    raise exception '%', v_problem using errcode = 'CP001';
  end if;
  new.used_at := now();
  new.released_at := null;
  return new;
end $$;

create trigger coupon_uses_check before insert on jaimini.coupon_uses
  for each row execute function jaimini.coupon_use_check();

-- A cancelled order gives its coupon back. Runs as the owner: the app itself may never change a use.
create function jaimini.coupon_release() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update jaimini.coupon_uses set released_at = now() where order_id = new.id and released_at is null;
  return null;
end $$;

create trigger member_orders_coupon_release after update of status on jaimini.member_orders
  for each row when (new.status = 'cancelled' and old.status <> 'cancelled' and new.coupon_code is not null)
  execute function jaimini.coupon_release();
