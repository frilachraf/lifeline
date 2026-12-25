-- A small copy of each photograph, so that a page of cards does not download
-- the originals. Null for videos, and for images a browser could not resize.
alter table public.attachments
  add column preview_path text unique,
  add constraint attachments_preview_matches_owner
    check (starts_with(preview_path, user_id::text || '/' || memory_id::text || '/'));
