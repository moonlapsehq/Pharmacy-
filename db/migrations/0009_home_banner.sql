-- Home banner: the pharmacy can put its own photo on any screen of the website's home banner.
-- A screen without a wide photo (or without a description of it) keeps the website's own design.
create table jaimini.banner_slides (
  slot text primary key check (slot in ('offer', 'rx', 'surgical', 'members')),
  wide_path text check (length(wide_path) <= 200),         -- computer photo (required for photo mode)
  wide_width integer check (wide_width > 0),
  wide_height integer check (wide_height > 0),
  phone_path text check (length(phone_path) <= 200),       -- optional tall photo for phones
  phone_width integer check (phone_width > 0),
  phone_height integer check (phone_height > 0),
  alt text not null default '' check (length(alt) <= 200),  -- what the photo shows
  link text not null default '' check (length(link) <= 220), -- '', a page ('/shop/'), 'product:<sku>' or 'whatsapp'
  updated_at timestamptz not null default now(),
  check ((wide_path is null) = (wide_width is null) and (wide_path is null) = (wide_height is null)),
  check ((phone_path is null) = (phone_width is null) and (phone_path is null) = (phone_height is null))
);
-- One row per screen, made before auditing starts so they don't count as unpublished changes.
insert into jaimini.banner_slides (slot) values ('offer'), ('rx'), ('surgical'), ('members');
create trigger touch before update on jaimini.banner_slides for each row execute function jaimini.touch_updated_at();
select jaimini.audit('jaimini.banner_slides');
