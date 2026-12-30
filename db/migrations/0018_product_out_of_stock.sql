-- Out of stock: an on/off mark staff set by hand (still no stock counting: the pharmacy's own
-- software does that). The product stays on the website, but customers can't add or order it.
alter table jaimini.products add column out_of_stock boolean not null default false;
