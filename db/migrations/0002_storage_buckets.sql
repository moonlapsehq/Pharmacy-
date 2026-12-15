-- Supabase Storage enforces these limits itself, before our server ever sees a file.
-- jaimini-incoming: quarantine for raw uploads (prescriptions and product photos), deleted after checking.
-- jaimini-rx:       checked, compressed prescriptions. Private forever.
-- jaimini-products: checked product photos (WebP only). Public.
-- No storage policies are added, so browsers (anon/authenticated) can't list, read or write any of them;
-- only our server, with the secret key, issues one-time signed upload/download links.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('jaimini-incoming', 'jaimini-incoming', false, 52428800, array['image/jpeg', 'image/png', 'image/webp', 'application/pdf']),
  ('jaimini-rx',       'jaimini-rx',       false, 52428800, array['image/webp', 'application/pdf']),
  ('jaimini-products', 'jaimini-products', true,  5242880,  array['image/webp'])
on conflict (id) do update set
  public = excluded.public,
  file_size_limit = excluded.file_size_limit,
  allowed_mime_types = excluded.allowed_mime_types;
