-- Sign-up now asks for a username and agreement to the Terms of Service and Code of Conduct.
-- Accounts made before this have no username (null) and no recorded agreement.
alter table users add column username text;
alter table users add column terms_accepted_at timestamptz;
create unique index users_username_idx on users (lower(username)) where username is not null;
