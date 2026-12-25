-- Product sizes: a product can come in sizes the customer picks from (S, M, L, 100 ml ...), each
-- with an optional own price (null = the product's selling price). Empty list = no sizes, as before.
-- The dashboard checks names and prices on every save; the database only keeps the shape sane.
alter table jaimini.products
  add column sizes jsonb not null default '[]'::jsonb
  constraint products_sizes_check check (jsonb_typeof(sizes) = 'array' and jsonb_array_length(sizes) <= 20);

-- The size a member ordered ('' = the product has no sizes; all older orders).
alter table jaimini.member_order_items
  add column size text not null default ''
  constraint member_order_items_size_check check (length(size) <= 40);
