-- Lifeline core schema: tables, constraints and indexes.
-- Access rules are in 20261225120100_security.sql, files in 20261225120200_storage.sql.

create type public.memory_type as enum (
  'event', 'period', 'note', 'photo', 'video', 'sticker', 'milestone'
);
create type public.date_precision as enum ('day', 'month', 'year');
create type public.sync_state as enum ('idle', 'syncing', 'error');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  username text check (username ~ '^[a-zA-Z0-9_]{3,30}$'),
  full_name text not null default '' check (char_length(full_name) <= 120),
  birthday date check (birthday >= date '1900-01-01'),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index profiles_username_key on public.profiles (lower(username));

-- Columns shared by every synced table:
--   edited_at   when the person made the change, by the client's clock
--   updated_at  when the server stored it
--   deleted_at  tombstone, so other devices learn about deletions
--   revision    per-user, strictly increasing; set only by the server

create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  color text check (color ~ '^#[0-9a-fA-F]{6}$'),
  icon text check (char_length(icon) <= 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 0,
  unique (id, user_id)
);
create unique index categories_user_name_key
  on public.categories (user_id, lower(name)) where deleted_at is null;
create index categories_sync_idx on public.categories (user_id, revision);

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 40),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 0,
  unique (id, user_id)
);
create unique index tags_user_name_key
  on public.tags (user_id, lower(name)) where deleted_at is null;
create index tags_sync_idx on public.tags (user_id, revision);

create table public.memories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null default '' check (char_length(title) <= 200),
  description text not null default '' check (char_length(description) <= 50000),
  memory_type public.memory_type not null default 'event',
  start_date date not null,
  -- Null for a single day, or for a period that is still going on.
  end_date date,
  date_precision public.date_precision not null default 'day',
  category_id uuid,
  is_favorite boolean not null default false,
  metadata jsonb not null default '{}'::jsonb check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 0,
  unique (id, user_id),
  constraint memories_dates_in_order check (end_date >= start_date),
  -- The composite key means a memory can only use its owner's categories.
  -- Deferred so that deleting an account can cascade in any order.
  constraint memories_category_fkey foreign key (category_id, user_id)
    references public.categories (id, user_id) deferrable initially deferred
);
create index memories_timeline_idx
  on public.memories (user_id, start_date desc, id) where deleted_at is null;
create index memories_sync_idx on public.memories (user_id, revision);
create index memories_category_idx on public.memories (category_id, user_id);

create table public.attachments (
  id uuid primary key default gen_random_uuid(),
  memory_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  file_name text not null check (char_length(file_name) between 1 and 255),
  file_path text not null unique,
  file_type text not null,
  file_size bigint not null check (file_size > 0),
  -- Null until the file itself has reached Storage.
  uploaded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 0,
  foreign key (memory_id, user_id)
    references public.memories (id, user_id) on delete cascade,
  constraint attachments_path_matches_owner
    check (starts_with(file_path, user_id::text || '/' || memory_id::text || '/'))
);
create index attachments_memory_idx on public.attachments (memory_id, user_id);
create index attachments_sync_idx on public.attachments (user_id, revision);

create table public.memory_tags (
  memory_id uuid not null,
  tag_id uuid not null,
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  edited_at timestamptz not null default now(),
  deleted_at timestamptz,
  revision bigint not null default 0,
  primary key (memory_id, tag_id),
  foreign key (memory_id, user_id)
    references public.memories (id, user_id) on delete cascade,
  foreign key (tag_id, user_id)
    references public.tags (id, user_id) on delete cascade
);
create index memory_tags_tag_idx on public.memory_tags (tag_id, user_id);
create index memory_tags_sync_idx on public.memory_tags (user_id, revision);

create table public.sync_metadata (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  device_id uuid not null,
  device_name text check (char_length(device_name) <= 120),
  last_pulled_revision bigint not null default 0 check (last_pulled_revision >= 0),
  last_synced_at timestamptz,
  sync_status public.sync_state not null default 'idle',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, device_id)
);

-- ---------------------------------------------------------------------------
-- Revisions
-- ---------------------------------------------------------------------------

create schema if not exists private;

-- No foreign key: an account deletion can touch memories while cascading, and
-- must not fail because the user row is already gone. Cleaned up by a trigger.
create table private.sync_counters (
  user_id uuid primary key,
  last_revision bigint not null
);

-- Updating the counter row locks it until commit, so one user's revisions
-- become visible in order. With a sequence, a device could read past a
-- revision that had not been committed yet and never see it.
create function private.stamp_synced_row()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.user_id := old.user_id;
    new.created_at := old.created_at;
  end if;

  insert into private.sync_counters as c (user_id, last_revision)
  values (new.user_id, 1)
  on conflict (user_id) do update set last_revision = c.last_revision + 1
  returning c.last_revision into new.revision;

  new.updated_at := now();
  return new;
end;
$$;

create trigger stamp before insert or update on public.categories
  for each row execute function private.stamp_synced_row();
create trigger stamp before insert or update on public.tags
  for each row execute function private.stamp_synced_row();
create trigger stamp before insert or update on public.memories
  for each row execute function private.stamp_synced_row();
create trigger stamp before insert or update on public.attachments
  for each row execute function private.stamp_synced_row();
create trigger stamp before insert or update on public.memory_tags
  for each row execute function private.stamp_synced_row();

create function private.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger touch before update on public.sync_metadata
  for each row execute function private.touch_updated_at();

-- ---------------------------------------------------------------------------
-- Account lifecycle
-- ---------------------------------------------------------------------------

create function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, left(coalesce(new.raw_user_meta_data ->> 'full_name', ''), 120));
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

create function private.handle_deleted_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from private.sync_counters where user_id = old.id;
  return null;
end;
$$;

create trigger on_auth_user_deleted after delete on auth.users
  for each row execute function private.handle_deleted_user();
