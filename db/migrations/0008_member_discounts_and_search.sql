-- Member discounts the pharmacy can edit, and product search that stays fast at 1 lakh products.
-- Discount precedence: product % (if set) > category % (if set) > the standard % in settings.
-- products.discount_eligible = false still means "no member discount on this product".

create table jaimini.settings (
  id boolean primary key default true check (id),            -- exactly one row
  member_discount_pct numeric(5, 2) not null default 5 check (member_discount_pct between 0 and 100),
  member_discount_on_rx boolean not null default false,       -- prescription medicines get the member discount?
  updated_at timestamptz not null default now()
);
insert into jaimini.settings default values;
create trigger settings_touch before update on jaimini.settings for each row execute function jaimini.touch_updated_at();
select jaimini.audit('jaimini.settings');

alter table jaimini.categories add column member_discount_pct numeric(5, 2) check (member_discount_pct between 0 and 100);
alter table jaimini.products add column member_discount_pct numeric(5, 2) check (member_discount_pct between 0 and 100);

-- Keep today's website rule: no member discount on infant formula.
update jaimini.categories set member_discount_pct = 0 where slug = 'infant-formula';

-- Search ("contains") and the list's filters and sorting.
create extension if not exists pg_trgm with schema extensions;
create index products_search_trgm on jaimini.products
  using gin ((name || ' ' || sku || ' ' || coalesce(brand, '')) extensions.gin_trgm_ops);
create index products_subcategory_idx on jaimini.products (subcategory_id);
create index products_updated_idx on jaimini.products (updated_at desc);
create index products_price_idx on jaimini.products (price);
create index products_name_idx on jaimini.products (lower(name));
