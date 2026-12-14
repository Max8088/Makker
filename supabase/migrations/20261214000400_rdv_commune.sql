-- Commune publique : la dernière partie du lieu, et non tout ce qui suit la première virgule.
-- « Berges du Rhône, Pont Gallieni, Lyon 7e » donnait « Pont Gallieni, Lyon 7e » ; maintenant « Lyon 7e ».

create or replace function private.commune(p_lieu text)
returns text
language sql immutable set search_path = ''
as $$
  select case when position(', ' in coalesce(p_lieu, '')) > 0
    then regexp_replace(p_lieu, '^.*, ', '')
    else p_lieu end;
$$;

-- Corrige les sorties concernées sans repasser par le tri (qui prendrait la commune pour une nouvelle adresse).
alter table public.sorties disable trigger proteger_rdv;
update public.sorties s
set lieu = private.commune(r.lieu_rencontre),
    lieu_rencontre = private.commune(r.lieu_rencontre)
from public.sorties_rdv r
where r.sortie_id = s.id
  and s.lieu_rencontre is distinct from private.commune(r.lieu_rencontre);
alter table public.sorties enable trigger proteger_rdv;
