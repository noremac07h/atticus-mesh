-- Study Mesh photos in Supabase Storage (run once, in the SQL editor of the
-- "Atticus Habits" project). A private bucket: each user reads and writes only
-- files under a folder named by their own user id, as the docs table's RLS does.
-- Until this exists, shim.js keeps storing photos as before (in the docs table).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('mesh-photos', 'mesh-photos', false, 8388608, array['image/webp', 'image/jpeg', 'image/png', 'image/gif', 'image/heic'])
on conflict (id) do nothing;

create policy "mesh photos: read own" on storage.objects for select to authenticated
  using (bucket_id = 'mesh-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "mesh photos: insert own" on storage.objects for insert to authenticated
  with check (bucket_id = 'mesh-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "mesh photos: update own" on storage.objects for update to authenticated
  using (bucket_id = 'mesh-photos' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'mesh-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "mesh photos: delete own" on storage.objects for delete to authenticated
  using (bucket_id = 'mesh-photos' and (storage.foldername(name))[1] = (select auth.uid())::text);
