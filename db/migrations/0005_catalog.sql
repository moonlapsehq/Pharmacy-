-- Catalog: categories, subcategories, products, product photos.
-- No stock tracking (the pharmacy's own software does that). A product without a price
-- is shown as "Ask the price on WhatsApp", never with an invented number.

create table jaimini.categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 60),
  name text not null check (length(name) between 1 and 80),
  name_ne text check (length(name_ne) <= 80),
  description text check (length(description) <= 300),
  image_path text check (length(image_path) <= 200),
  sort integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table jaimini.subcategories (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references jaimini.categories (id) on delete cascade,
  name text not null check (length(name) between 1 and 80),
  sort integer not null default 0,
  created_at timestamptz not null default now(),
  unique (category_id, name)
);

create table jaimini.products (
  id uuid primary key default gen_random_uuid(),
  sku text not null unique check (sku ~ '^[A-Za-z0-9._-]{1,40}$'),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 120),
  name text not null check (length(name) between 1 and 160),
  brand text check (length(brand) <= 80),
  category_id uuid not null references jaimini.categories (id) on delete restrict,
  subcategory_id uuid references jaimini.subcategories (id) on delete set null,
  pack text check (length(pack) <= 80),
  price numeric(10, 2) check (price >= 0 and price < 10000000),
  mrp numeric(10, 2) check (mrp >= 0 and mrp < 10000000),
  published boolean not null default false,
  featured boolean not null default false,
  bestseller boolean not null default false,
  new_arrival boolean not null default false,
  special_offer boolean not null default false,
  rx_required boolean not null default false,
  discount_eligible boolean not null default true,
  short_desc text check (length(short_desc) <= 300),
  usage text check (length(usage) <= 1000),
  storage text check (length(storage) <= 500),
  compliance_note text check (length(compliance_note) <= 500),
  archived_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (mrp is null or price is null or mrp >= price),
  check (not (published and archived_at is not null))
);
create index products_category_idx on jaimini.products (category_id);
create index products_listing_idx on jaimini.products (published, archived_at);

create table jaimini.product_images (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references jaimini.products (id) on delete cascade,
  path text not null unique check (path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}$'),  -- <product id>/<image id>, sizes added as -600.webp / -1200.webp
  width integer not null check (width > 0),
  height integer not null check (height > 0),
  sort integer not null default 0,
  created_at timestamptz not null default now()
);
create index product_images_product_idx on jaimini.product_images (product_id, sort);

create trigger touch before update on jaimini.categories for each row execute function jaimini.touch_updated_at();
create trigger touch before update on jaimini.products for each row execute function jaimini.touch_updated_at();

select jaimini.audit('jaimini.categories');
select jaimini.audit('jaimini.subcategories');
select jaimini.audit('jaimini.products');
select jaimini.audit('jaimini.product_images');
