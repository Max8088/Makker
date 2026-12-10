-- Sécurité du stockage des fichiers (photos de profil et médias des chats).
--
-- Avant : n'importe qui, même sans compte, pouvait lister, envoyer ou remplacer
-- n'importe quel fichier, dans tous les espaces.
-- Après : seul un membre connecté envoie des fichiers, uniquement à son nom et
-- au bon endroit. Il ne peut modifier ou supprimer que ses propres fichiers.
--
-- Les deux espaces restent « publics » : les images déjà envoyées restent
-- affichables par leur lien, comme aujourd'hui. Rien ne change dans l'app.
--
-- Chemins utilisés par l'app :
--   avatars     : <id utilisateur>-<horodatage>.<ext>
--   ride-media  : <id sortie>/<id utilisateur>_<horodatage>.<ext>   (chat de groupe)
--                 dm/<id utilisateur>_<horodatage>.<ext>            (messages privés)

drop policy if exists "Allow read 1oj01fe_0" on storage.objects;
drop policy if exists "Allow update 1oj01fe_0" on storage.objects;
drop policy if exists "Allow update 1oj01fe_1" on storage.objects;
drop policy if exists "Allow upload 1oj01fe_0" on storage.objects;

-- Un média de chat ne peut être envoyé que dans « dm/ » ou dans le dossier
-- d'une sortie dont on est membre, et son nom doit commencer par son propre id.
create or replace function private.peut_envoyer_media(p_name text)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when array_length(string_to_array(p_name, '/'), 1) <> 2 then false
    when split_part(p_name, '/', 2) not like (select auth.uid())::text || '\_%' then false
    when split_part(p_name, '/', 1) = 'dm' then true
    when split_part(p_name, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then private.est_membre_sortie(split_part(p_name, '/', 1)::uuid)
    else false
  end;
$$;

revoke all on function private.peut_envoyer_media(text) from public;
grant execute on function private.peut_envoyer_media(text) to authenticated;

create policy "stockage : voir ses propres fichiers"
  on storage.objects for select to authenticated
  using (
    bucket_id in ('avatars', 'ride-media')
    and owner_id = (select auth.uid())::text
  );

create policy "stockage : envoyer sa photo de profil"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and position('/' in name) = 0
    and name like (select auth.uid())::text || '-%'
  );

create policy "stockage : envoyer un média de chat"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'ride-media'
    and private.peut_envoyer_media(name)
  );

create policy "stockage : remplacer ses propres fichiers"
  on storage.objects for update to authenticated
  using (
    bucket_id in ('avatars', 'ride-media')
    and owner_id = (select auth.uid())::text
  )
  with check (
    bucket_id in ('avatars', 'ride-media')
    and owner_id = (select auth.uid())::text
  );

create policy "stockage : supprimer ses propres fichiers"
  on storage.objects for delete to authenticated
  using (
    bucket_id in ('avatars', 'ride-media')
    and owner_id = (select auth.uid())::text
  );
