-- Two categories with the same name would look identical in the dashboard and on the website.
create unique index categories_name_key on jaimini.categories (lower(name));
