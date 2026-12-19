-- Blog posts. The body is the editor's JSON; the website build turns it into HTML with an
-- allowlist renderer. "Scheduled" is not a status: it is a published post whose publish_at is
-- still in the future. The web address (slug) is locked by the app once first_published_at is set.

create table jaimini.blog_posts (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$' and length(slug) <= 80),
  title text not null check (length(title) between 1 and 160),
  excerpt text check (length(excerpt) <= 160),
  body jsonb not null default '{"type":"doc","content":[]}',
  cover_path text check (length(cover_path) <= 200),
  cover_alt text check (length(cover_alt) <= 200),
  labels text[] not null default '{}' check (cardinality(labels) <= 10),
  status text not null default 'draft' check (status in ('draft', 'review', 'published', 'trash')),
  publish_at timestamptz,
  first_published_at timestamptz,
  author_id uuid references jaimini.users (id) on delete set null,
  approved_by uuid references jaimini.users (id) on delete set null,
  reviewer_name text check (length(reviewer_name) <= 120),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (status <> 'published' or publish_at is not null)
);

create index blog_posts_live on jaimini.blog_posts (status, publish_at);
create trigger touch before update on jaimini.blog_posts for each row execute function jaimini.touch_updated_at();
select jaimini.audit('jaimini.blog_posts');
