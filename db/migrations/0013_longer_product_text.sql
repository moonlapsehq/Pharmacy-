-- Longer product descriptions (up to 5,000 characters) and "How to use" (up to 3,000).
-- The website shows the first lines of a long description with a "Read more" button.
alter table jaimini.products drop constraint products_short_desc_check;
alter table jaimini.products add constraint products_short_desc_check check (length(short_desc) <= 5000);
alter table jaimini.products drop constraint products_usage_check;
alter table jaimini.products add constraint products_usage_check check (length(usage) <= 3000);
