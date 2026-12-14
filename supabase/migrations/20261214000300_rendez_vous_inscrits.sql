-- Point de rendez-vous réservé aux inscrits.
-- L'adresse exacte et les coordonnées vont dans `sorties_rdv`, lisible seulement par les inscrits, l'organisateur et les admins.
-- Dans `sorties`, lisible par tous, il ne reste que la commune et le centre d'une case d'environ 500 m :
-- le vrai point est toujours à moins de 500 m de ce centre. C'est le serveur qui fait le tri, à chaque création
-- ou modification : les versions de l'app déjà installées sont donc protégées elles aussi.

-- ─── Ce qui est caché ─────────────────────────────────────────────────────────

create table if not exists public.sorties_rdv (
  sortie_id uuid primary key references public.sorties (id) on delete cascade deferrable initially deferred,
  lieu_rencontre text,
  latitude double precision,
  longitude double precision,
  -- Le tracé, plus tard (GPX).
  trace jsonb,
  updated_at timestamptz not null default now()
);

alter table public.sorties_rdv enable row level security;

create or replace function private.voit_rdv(p_sortie uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (select 1 from public.participations where sortie_id = p_sortie and user_id = (select auth.uid()))
      or exists (select 1 from public.sorties where id = p_sortie and createur_id = (select auth.uid()))
      or private.est_admin();
$$;

revoke all on function private.voit_rdv(uuid) from public;
grant execute on function private.voit_rdv(uuid) to authenticated;

revoke all on public.sorties_rdv from anon, authenticated;
grant select on public.sorties_rdv to authenticated;

drop policy if exists "rdv : inscrits, organisateur et admins" on public.sorties_rdv;
create policy "rdv : inscrits, organisateur et admins"
  on public.sorties_rdv for select to authenticated
  using (private.voit_rdv(sortie_id));

-- ─── Ce qui reste visible ─────────────────────────────────────────────────────

-- « Gare de Vaise, Lyon 9e » → « Lyon 9e ». Sans virgule, le lieu est déjà une commune ou un grand espace.
create or replace function private.commune(p_lieu text)
returns text
language sql immutable set search_path = ''
as $$
  select case when position(', ' in coalesce(p_lieu, '')) > 0
    then substring(p_lieu from position(', ' in p_lieu) + 2)
    else p_lieu end;
$$;

-- Centre de la case d'environ 500 m qui contient le point. Toujours le même pour un même lieu : on ne peut pas
-- retrouver le vrai point en comparant plusieurs sorties.
create or replace function private.case_lat(p double precision)
returns double precision language sql immutable set search_path = ''
as $$ select (floor(p / 0.0045) + 0.5) * 0.0045 $$;

create or replace function private.case_lon(p double precision)
returns double precision language sql immutable set search_path = ''
as $$ select (floor(p / 0.0065) + 0.5) * 0.0065 $$;

-- ─── Le tri, à chaque création ou modification ────────────────────────────────

create or replace function private.proteger_rdv()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- Rien de changé dans le lieu : on garde l'adresse exacte déjà rangée (les anciennes versions de l'app
  -- renvoient les valeurs publiques telles quelles quand on modifie seulement l'heure).
  if tg_op = 'UPDATE'
     and new.lieu is not distinct from old.lieu
     and new.lieu_rencontre is not distinct from old.lieu_rencontre
     and new.latitude is not distinct from old.latitude
     and new.longitude is not distinct from old.longitude then
    return new;
  end if;

  insert into public.sorties_rdv (sortie_id, lieu_rencontre, latitude, longitude, updated_at)
  values (new.id, coalesce(nullif(new.lieu_rencontre, ''), new.lieu), new.latitude, new.longitude, now())
  on conflict (sortie_id) do update
    set lieu_rencontre = excluded.lieu_rencontre, latitude = excluded.latitude, longitude = excluded.longitude, updated_at = now();

  new.lieu := private.commune(coalesce(nullif(new.lieu, ''), new.lieu_rencontre));
  new.lieu_rencontre := new.lieu;
  if new.latitude is not null and new.longitude is not null then
    new.latitude := private.case_lat(new.latitude);
    new.longitude := private.case_lon(new.longitude);
  end if;
  return new;
end;
$$;

revoke all on function private.proteger_rdv() from public;

-- ─── Les sorties déjà en base ─────────────────────────────────────────────────

-- Une fois seulement : une sortie qui a déjà son adresse rangée n'est pas retouchée.
insert into public.sorties_rdv (sortie_id, lieu_rencontre, latitude, longitude)
select id, coalesce(nullif(lieu_rencontre, ''), lieu), latitude, longitude
from public.sorties s
where not exists (select 1 from public.sorties_rdv r where r.sortie_id = s.id);

update public.sorties s
set lieu = private.commune(r.lieu_rencontre),
    lieu_rencontre = private.commune(r.lieu_rencontre),
    latitude = case when r.latitude is null then null else private.case_lat(r.latitude) end,
    longitude = case when r.longitude is null then null else private.case_lon(r.longitude) end
from public.sorties_rdv r
where r.sortie_id = s.id
  and (s.latitude is distinct from case when r.latitude is null then null else private.case_lat(r.latitude) end
       or s.lieu_rencontre is distinct from private.commune(r.lieu_rencontre));

-- Le déclencheur, après la reprise des sorties existantes.
drop trigger if exists proteger_rdv on public.sorties;
create trigger proteger_rdv
  before insert or update of lieu, lieu_rencontre, latitude, longitude on public.sorties
  for each row execute function private.proteger_rdv();

-- ─── Les séries recopient l'adresse exacte, pas la commune ────────────────────

create or replace function public.creer_serie(p_sortie uuid, p_rythme int)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sorties;
  r public.sorties_rdv;
  v_id uuid;
begin
  if p_rythme not in (7, 14) then
    raise exception 'Rythme inconnu';
  end if;
  select * into s from public.sorties where id = p_sortie for update;
  if not found or s.createur_id is distinct from (select auth.uid()) then
    raise exception 'Sortie introuvable';
  end if;
  if s.serie_id is not null then
    return s.serie_id;
  end if;
  select * into r from public.sorties_rdv where sortie_id = p_sortie;
  insert into public.series (createur_id, rythme, modele, derniere_date)
    values (
      s.createur_id, p_rythme,
      (to_jsonb(s) - array['id', 'date_sortie', 'created_at', 'serie_id'])
        || case when r.sortie_id is null then '{}'::jsonb else jsonb_build_object(
             'lieu', r.lieu_rencontre, 'lieu_rencontre', r.lieu_rencontre, 'latitude', r.latitude, 'longitude', r.longitude) end,
      to_date(s.date_sortie, 'DD/MM/YYYY'))
    returning id into v_id;
  update public.sorties set serie_id = v_id where id = p_sortie;
  perform private.prolonger_serie(v_id);
  return v_id;
end;
$$;

revoke all on function public.creer_serie(uuid, int) from public, anon;
grant execute on function public.creer_serie(uuid, int) to authenticated;
