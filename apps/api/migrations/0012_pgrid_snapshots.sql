-- One row per Pgrid product per day, saved by the daily Pgrid refresh (apps/api/src/pgrid.ts).
-- Pgrid only shares a 90-day summary, not every day's price, so the site keeps its own daily record here.
create table pgrid_snapshots (
  pgrid text not null,
  day date not null,
  price_cents integer,
  stores integer not null default 0,
  coupon boolean not null default false,
  low30_cents integer,
  low30_date date,
  low90_cents integer,
  low90_date date,
  high90_cents integer,
  high90_date date,
  usual_cents integer,
  days integer not null default 0,
  checked_at timestamptz not null default now(),
  primary key (pgrid, day)
);

-- Pgrid's lowest price for each day, as its MCP server sends them with each product (the last 90 days). Saved every
-- day, so the record keeps growing past 90 days.
create table pgrid_daily (
  pgrid text not null,
  day date not null,
  price_cents integer not null,
  primary key (pgrid, day)
);
