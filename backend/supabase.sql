-- Likes and comments. Paste all of this into Supabase > SQL Editor > Run (once).
-- Later, replace the all-zero id in is_owner() with your own user id (backend/README.md, step 4) and run this again.

create table if not exists likes (
  entry text not null check (entry ~ '^(devlogs|projects|renders|research|writings)--[a-z0-9-]{1,100}$'),
  visitor uuid not null default auth.uid(),
  at timestamptz not null default now(),
  primary key (entry, visitor)
);

create table if not exists comments (
  id uuid primary key default gen_random_uuid(),
  entry text not null check (entry ~ '^(devlogs|projects|renders|research|writings)--[a-z0-9-]{1,100}$'),
  uid uuid not null default auth.uid(),
  name text not null check (char_length(name) between 1 and 40),
  text text not null check (char_length(text) between 1 and 1000),
  reply uuid references comments(id) on delete cascade,
  at timestamptz not null default now()
);
create index if not exists comments_entry on comments (entry, at);

-- Ten comments per visitor per entry.
create or replace function limit_comments() returns trigger language plpgsql as $$
begin
  if (select count(*) from comments where entry = new.entry and uid = new.uid) >= 10 then
    raise exception 'LIMIT';
  end if;
  return new;
end $$;
drop trigger if exists limit_comments on comments;
create trigger limit_comments before insert on comments for each row execute function limit_comments();

-- The owner may delete any comment.
create or replace function is_owner() returns boolean language sql stable as $$
  select auth.uid() = '00000000-0000-0000-0000-000000000000'::uuid
$$;

-- Like counts, readable by everyone.
create or replace view entry_likes as select entry, count(*)::int as likes from likes group by entry;

alter table likes enable row level security;
alter table comments enable row level security;

drop policy if exists "see own likes" on likes;
drop policy if exists "like" on likes;
drop policy if exists "unlike" on likes;
create policy "see own likes" on likes for select to authenticated using (visitor = auth.uid());
create policy "like" on likes for insert to authenticated with check (visitor = auth.uid());
create policy "unlike" on likes for delete to authenticated using (visitor = auth.uid());

drop policy if exists "read comments" on comments;
drop policy if exists "comment" on comments;
drop policy if exists "delete comment" on comments;
create policy "read comments" on comments for select to anon, authenticated using (true);
create policy "comment" on comments for insert to authenticated with check (uid = auth.uid());
create policy "delete comment" on comments for delete to authenticated using (uid = auth.uid() or is_owner());

grant select on entry_likes to anon, authenticated;
grant select on comments to anon, authenticated;
grant select, insert, delete on likes to authenticated;
grant insert, delete on comments to authenticated;
