-- Email sign-ups. Paste all of this into Supabase > SQL Editor > Run (safe to run again).
-- Visitors can add an address but nobody can read the list through the site. Read it in Table Editor > subscribers.
-- token: the secret in each email's unsubscribe link. Nobody can read it through the site.

create table if not exists subscribers (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check (char_length(email) between 5 and 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  at timestamptz not null default now()
);

alter table subscribers add column if not exists token uuid not null default gen_random_uuid();
create unique index if not exists subscribers_token on subscribers (token);

alter table subscribers enable row level security;

drop policy if exists "subscribe" on subscribers;
create policy "subscribe" on subscribers for insert to anon, authenticated with check (true);

grant insert on subscribers to anon, authenticated;
