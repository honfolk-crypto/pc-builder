-- Cases users add from photos. They join the catalogue as 'pending' parts: listed only for the person who added them
-- (a build that uses one still opens for anyone) until an admin approves them ('live') or rejects them.
alter table parts add column status text not null default 'live' check (status in ('live','pending','rejected'));
alter table parts add column submitted_by integer references users(id) on delete set null;
create index parts_pending_idx on parts (submitted_by) where status <> 'live';

-- The photos and AI answer behind each added case, kept for the review.
create table case_submissions (
  id serial primary key,
  part_id integer not null unique references parts(id) on delete cascade,
  user_id integer references users(id) on delete set null,
  -- Downscaled photos as [{ mime, data (base64) }].
  photos jsonb not null default '[]',
  -- What the AI said: identified model, confidence, sources, which numbers it estimated.
  ai jsonb,
  review_note text,
  created_at timestamptz not null default now(),
  reviewed_at timestamptz
);
