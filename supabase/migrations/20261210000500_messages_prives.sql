-- Messages privés : plus besoin d'être « partenaires » pour s'écrire.
--
-- Je peux écrire à quelqu'un si aucun de nous deux n'a bloqué l'autre, et si :
--   1. on a (ou on a eu) une sortie en commun,
--   2. ou cette personne organise une sortie à venir (pour poser une question avant de s'inscrire),
--   3. ou elle m'a déjà écrit,
--   4. ou on était déjà partenaires dans l'ancienne version.
--
-- Les messages privés arrivent aussi en direct, comme ceux des groupes.

create or replace function private.peut_ecrire_a(p_autre uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  with moi as (select (select auth.uid()) as id)
  select p_autre <> moi.id
    and not exists (
      select 1 from public.blocked_users b
      where (b.blocker_id = moi.id and b.blocked_id = p_autre)
         or (b.blocker_id = p_autre and b.blocked_id = moi.id)
    )
    and (
      exists (
        select 1 from public.sorties s
        where (s.createur_id = moi.id
               or exists (select 1 from public.participations p where p.sortie_id = s.id and p.user_id = moi.id))
          and (s.createur_id = p_autre
               or exists (select 1 from public.participations p where p.sortie_id = s.id and p.user_id = p_autre))
      )
      or exists (
        -- date_sortie est un texte JJ/MM/AAAA : on le compare à l'envers (AAAAMMJJ).
        select 1 from public.sorties s
        where s.createur_id = p_autre
          and right(s.date_sortie, 4) || substr(s.date_sortie, 4, 2) || left(s.date_sortie, 2)
              >= to_char(now() at time zone 'Europe/Paris', 'YYYYMMDD')
      )
      or exists (
        select 1 from public.direct_messages d
        where d.sender_id = p_autre and d.receiver_id = moi.id
      )
      or private.sont_partenaires(moi.id, p_autre)
    )
  from moi;
$$;

revoke all on function private.peut_ecrire_a(uuid) from public;
grant execute on function private.peut_ecrire_a(uuid) to authenticated;

drop policy if exists "messages privés : envoi à un partenaire" on public.direct_messages;
drop policy if exists "messages privés : envoi autorisé" on public.direct_messages;
create policy "messages privés : envoi autorisé"
  on public.direct_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.peut_ecrire_a(receiver_id)
  );

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'direct_messages'
  ) then
    alter publication supabase_realtime add table public.direct_messages;
  end if;
end
$$;
