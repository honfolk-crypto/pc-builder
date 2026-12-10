-- Parts catalogue. `specs` holds the category-specific fields (see packages/shared/src/types.ts).
create table parts (
  id serial primary key,
  category text not null check (category in ('case','mobo','cpu','cool','ram','gpu','stor','psu')),
  slug text not null unique,
  name text not null,
  brand text not null,
  type text,
  mpn text,
  specs jsonb not null default '{}',
  sample_price_cents integer,
  created_at timestamptz not null default now()
);
create index parts_category_idx on parts (category);
create index parts_mpn_idx on parts (lower(mpn)) where mpn is not null;

-- Retailers and how to fetch their product feed (optional).
create table retailers (
  id serial primary key,
  slug text not null unique,
  name text not null,
  website text,
  feed_url text,
  feed_config jsonb,
  enabled boolean not null default false,
  created_at timestamptz not null default now()
);

-- Current price of a part at a retailer. One row per (part, retailer).
create table offers (
  id serial primary key,
  part_id integer not null references parts(id) on delete cascade,
  retailer_id integer not null references retailers(id) on delete cascade,
  price_cents integer not null check (price_cents >= 0),
  shipping_cents integer,
  stock text not null default 'unknown' check (stock in ('in','out','unknown')),
  url text,
  retailer_sku text,
  note text,
  checked_at timestamptz not null default now(),
  unique (part_id, retailer_id)
);
create index offers_part_idx on offers (part_id);

-- One row each time a price or stock status changes.
create table price_history (
  id bigserial primary key,
  part_id integer not null references parts(id) on delete cascade,
  retailer_id integer not null references retailers(id) on delete cascade,
  price_cents integer not null,
  stock text not null,
  recorded_at timestamptz not null default now()
);
create index price_history_part_idx on price_history (part_id, recorded_at);

-- Which retailer product (SKU) is which of our parts.
create table retailer_products (
  retailer_id integer not null references retailers(id) on delete cascade,
  retailer_sku text not null,
  part_id integer not null references parts(id) on delete cascade,
  primary key (retailer_id, retailer_sku)
);

-- Feed products we could not match to a part yet. Match them via POST /api/admin/match.
create table unmatched_products (
  id serial primary key,
  retailer_id integer not null references retailers(id) on delete cascade,
  retailer_sku text not null,
  title text not null,
  mpn text,
  price_cents integer not null,
  shipping_cents integer,
  stock text not null default 'unknown',
  url text,
  seen_at timestamptz not null default now(),
  unique (retailer_id, retailer_sku)
);

create table ingest_runs (
  id serial primary key,
  retailer_id integer references retailers(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  status text not null default 'running' check (status in ('running','ok','failed')),
  stats jsonb,
  error text
);

create table users (
  id serial primary key,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

-- Saved builds. `data` is the validated build document (parts + fan layout).
create table builds (
  id serial primary key,
  slug text not null unique,
  user_id integer references users(id) on delete set null,
  name text not null default 'Untitled build',
  data jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index builds_user_idx on builds (user_id);
