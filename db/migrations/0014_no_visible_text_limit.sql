-- Description and "How to use" have no visible limit in the dashboard. A very high safety cap
-- (20,000 characters, about ten pages) stays so a broken paste can't flood the database.
alter table jaimini.products drop constraint products_short_desc_check;
alter table jaimini.products add constraint products_short_desc_check check (length(short_desc) <= 20000);
alter table jaimini.products drop constraint products_usage_check;
alter table jaimini.products add constraint products_usage_check check (length(usage) <= 20000);
