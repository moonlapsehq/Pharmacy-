-- Member prescriptions: only signed-in members can send one. The files live in the private
-- jaimini-rx bucket (photos re-encoded to WebP, PDFs as sent) and are shown to staff through
-- short-lived signed links. No jaimini.audit() trigger here, so health details are never copied
-- into audit_log; staff actions log explicitly via jaimini.log_event(...).

create table jaimini.member_prescriptions (
  id uuid primary key default gen_random_uuid(),
  rx_ref text not null unique check (rx_ref ~ '^RX-[0-9]{8}-[A-Z0-9]{4,8}$'),
  member_id uuid not null references jaimini.members (id) on delete cascade,
  patient_name text not null check (length(patient_name) between 1 and 120),
  phone text not null check (length(phone) between 7 and 20),
  order_ref text check (length(order_ref) <= 40),
  notes text check (length(notes) <= 500),
  status text not null default 'pending' check (status in ('pending', 'verified', 'clarify', 'rejected')),
  staff_note text check (length(staff_note) <= 300),
  reviewed_by uuid references jaimini.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger member_prescriptions_touch before update on jaimini.member_prescriptions
  for each row execute function jaimini.touch_updated_at();

create index member_prescriptions_member_created_idx on jaimini.member_prescriptions (member_id, created_at desc);
create index member_prescriptions_status_idx on jaimini.member_prescriptions (status, created_at desc);

create table jaimini.member_prescription_files (
  id uuid primary key default gen_random_uuid(),
  prescription_id uuid not null references jaimini.member_prescriptions (id) on delete cascade,
  position integer not null check (position between 0 and 9),
  path text not null unique check (length(path) <= 200),
  kind text not null check (kind in ('image', 'pdf')),
  original_name text not null check (length(original_name) between 1 and 160),
  bytes integer not null check (bytes > 0),
  width integer,
  height integer,
  unique (prescription_id, position)
);

-- A blog post can be about one product; the product page then links to it.
alter table jaimini.blog_posts
  add column product_id uuid references jaimini.products (id) on delete set null;

create index blog_posts_product_idx on jaimini.blog_posts (product_id) where product_id is not null;
