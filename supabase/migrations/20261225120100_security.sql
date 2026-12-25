-- Every row is private to the user who owns it.
--
-- There is no DELETE privilege for clients on synced tables: deleting means
-- setting deleted_at, otherwise other devices would never hear about it.

revoke all on schema private from public, anon, authenticated;
revoke all on all tables in schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

revoke all on
  public.profiles, public.categories, public.tags, public.memories,
  public.attachments, public.memory_tags, public.sync_metadata
from anon, authenticated;

grant select, insert, update on
  public.categories, public.tags, public.memories,
  public.attachments, public.memory_tags
to authenticated;
grant select on public.profiles to authenticated;
grant update (username, full_name, birthday, avatar_url) on public.profiles to authenticated;
grant select, insert, update, delete on public.sync_metadata to authenticated;

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.tags enable row level security;
alter table public.memories enable row level security;
alter table public.attachments enable row level security;
alter table public.memory_tags enable row level security;
alter table public.sync_metadata enable row level security;
alter table private.sync_counters enable row level security;

-- `(select auth.uid())` is evaluated once per query instead of once per row.

create policy "Read own profile" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Update own profile" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "Own categories" on public.categories
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Own tags" on public.tags
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Own memories" on public.memories
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Own attachments" on public.attachments
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Own memory tags" on public.memory_tags
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "Own devices" on public.sync_metadata
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
