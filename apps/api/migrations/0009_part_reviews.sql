-- Part reviews: a logged-in user can give each part a star rating (1 to 5) and a short write-up.
-- One review per user per part; writing again replaces it.
create table part_reviews (
  id serial primary key,
  part_id integer not null references parts(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  rating smallint not null check (rating between 1 and 5),
  body text,
  author text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (part_id, user_id)
);
create index part_reviews_part_idx on part_reviews (part_id, updated_at desc);
