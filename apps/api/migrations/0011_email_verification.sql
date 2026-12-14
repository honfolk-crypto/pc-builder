-- Email verification and password resets.
-- Accounts made before this were never asked to verify, so they count as verified.
alter table users add column email_verified_at timestamptz;
update users set email_verified_at = coalesce(created_at, now());

-- One-time links sent by email. Only a SHA-256 hash of each token is stored.
create table email_tokens (
  id bigserial primary key,
  user_id integer not null references users (id) on delete cascade,
  purpose text not null check (purpose in ('verify', 'reset')),
  token_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);
create index email_tokens_user_idx on email_tokens (user_id, purpose);
