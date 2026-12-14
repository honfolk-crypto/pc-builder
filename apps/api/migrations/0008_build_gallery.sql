-- Build gallery: an owner can list a saved build in the gallery with a short write-up and a cover picture.
-- price_cents is the parts total worked out on the server when the build is shared or updated, for sorting.
alter table builds add column is_public boolean not null default false;
alter table builds add column published_at timestamptz;
alter table builds add column author text;
alter table builds add column description text;
alter table builds add column price_cents integer;
alter table builds add column views integer not null default 0;
-- The cover picture (usually the build's AI photo), kept apart so listing builds stays light.
create table build_photos (
  build_id integer primary key references builds(id) on delete cascade,
  mime text not null,
  data bytea not null
);
create table build_likes (
  build_id integer not null references builds(id) on delete cascade,
  user_id integer not null references users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (build_id, user_id)
);
create index builds_public_idx on builds (published_at desc) where is_public;
