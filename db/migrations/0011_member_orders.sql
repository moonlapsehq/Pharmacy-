-- Member orders: saved strictly for authenticated members so pharmacy staff can verify
-- membership, review pricing/discounts, and approve orders inside the member's Admin profile.
-- Guest (non-member) checkouts never write to these tables.

create table jaimini.member_orders (
  id uuid primary key default gen_random_uuid(),
  order_ref text not null unique check (order_ref ~ '^JP-[0-9]{8}-[A-Z0-9]{4,8}$'),
  member_id uuid not null references jaimini.members (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'approved', 'completed', 'cancelled')),
  customer_name text not null check (length(customer_name) between 1 and 120),
  customer_email text not null check (length(customer_email) <= 254),
  customer_phone text not null check (length(customer_phone) between 7 and 20),
  fulfillment text not null default 'whatsapp' check (fulfillment in ('whatsapp', 'delivery', 'pickup')),
  delivery_address text check (length(delivery_address) <= 300),
  notes text check (length(notes) <= 500),
  subtotal numeric(10, 2) not null default 0 check (subtotal >= 0),
  discount_amount numeric(10, 2) not null default 0 check (discount_amount >= 0),
  total numeric(10, 2) not null default 0 check (total >= 0),
  has_unpriced_items boolean not null default false,
  has_rx_items boolean not null default false,
  reviewed_by uuid references jaimini.users (id) on delete set null,
  reviewed_at timestamptz,
  staff_note text check (length(staff_note) <= 300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger member_orders_touch before update on jaimini.member_orders
  for each row execute function jaimini.touch_updated_at();

create index member_orders_member_created_idx on jaimini.member_orders (member_id, created_at desc);
create index member_orders_status_idx on jaimini.member_orders (status, created_at desc);

create table jaimini.member_order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references jaimini.member_orders (id) on delete cascade,
  product_id uuid references jaimini.products (id) on delete set null,
  sku text not null check (length(sku) between 1 and 40),
  name text not null check (length(name) between 1 and 160),
  pack text not null default '' check (length(pack) <= 80),
  qty integer not null check (qty between 1 and 999),
  unit_price numeric(10, 2) check (unit_price is null or unit_price >= 0),
  discount_pct numeric(5, 2) not null default 0 check (discount_pct between 0 and 100),
  line_discount numeric(10, 2) not null default 0 check (line_discount >= 0),
  line_total numeric(10, 2) check (line_total is null or line_total >= 0),
  rx_required boolean not null default false
);

create index member_order_items_order_idx on jaimini.member_order_items (order_id);
