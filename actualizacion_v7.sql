-- =============================================================
-- Actualización v7: foto de perfil para cada usuario
-- Ejecutar UNA vez en Supabase > SQL Editor.
-- =============================================================

insert into storage.buckets (id, name, public) values ('avatares', 'avatares', true) on conflict (id) do nothing;

alter table public.perfiles add column if not exists avatar_path text;

drop policy if exists "avatares leer" on storage.objects;
drop policy if exists "avatares subir" on storage.objects;
drop policy if exists "avatares cambiar" on storage.objects;
drop policy if exists "avatares borrar" on storage.objects;

create policy "avatares leer" on storage.objects for select
  using (bucket_id = 'avatares');

create policy "avatares subir" on storage.objects for insert to authenticated
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatares cambiar" on storage.objects for update to authenticated
  using (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatares' and (storage.foldername(name))[1] = auth.uid()::text);

create policy "avatares borrar" on storage.objects for delete to authenticated
  using (bucket_id = 'avatares' and ((storage.foldername(name))[1] = auth.uid()::text or public.es_director()));
