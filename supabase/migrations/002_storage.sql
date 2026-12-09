-- Optional mission photos. Skip this file if you are not using Supabase Storage.
-- Paths look like {crew_id}/{mission_id}.jpg and are readable only by that crew.

insert into storage.buckets (id, name, public)
values ('mission-photos', 'mission-photos', false)
on conflict (id) do nothing;

create policy mission_photos_read on storage.objects
  for select to authenticated
  using (
    bucket_id = 'mission-photos'
    and (storage.foldername(name))[1] = public.my_crew_id()::text
  );

create policy mission_photos_write on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'mission-photos'
    and (storage.foldername(name))[1] = public.my_crew_id()::text
  );

create policy mission_photos_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'mission-photos'
    and (storage.foldername(name))[1] = public.my_crew_id()::text
  );
