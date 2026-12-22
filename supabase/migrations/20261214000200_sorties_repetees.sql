-- Sorties répétées : « Chaque semaine » ou « Toutes les 2 semaines ».
-- Chaque date est une vraie sortie (ses inscrits, sa discussion), reliée aux autres par une série.
-- Les dates sont créées 8 semaines à l'avance, puis une tâche planifiée prolonge la série chaque nuit.
-- Une date annulée n'est jamais recréée : la série retient la dernière date qu'elle a créée.

-- ─── La série ─────────────────────────────────────────────────────────────────

create table if not exists public.series (
  id uuid primary key default gen_random_uuid(),
  createur_id uuid not null references auth.users (id) on delete cascade,
  -- Nombre de jours entre deux dates.
  rythme smallint not null check (rythme in (7, 14)),
  -- Ce qui est recopié pour chaque nouvelle date : tout sauf la date elle-même.
  modele jsonb not null,
  derniere_date date not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.sorties add column if not exists serie_id uuid references public.series (id) on delete set null;
create index if not exists sorties_serie_idx on public.sorties (serie_id);
create index if not exists series_createur_idx on public.series (createur_id);

alter table public.series enable row level security;

-- On lit le rythme d'une série (« Chaque semaine »), jamais son modèle. On ne l'écrit que par les fonctions plus bas.
revoke all on public.series from anon, authenticated;
grant select (id, createur_id, rythme, active, created_at) on public.series to authenticated;

drop policy if exists "series : lisibles par les membres" on public.series;
create policy "series : lisibles par les membres"
  on public.series for select to authenticated
  using (true);

-- ─── Créer les dates d'une série ──────────────────────────────────────────────

-- Ajoute les dates qui manquent pour couvrir les 8 prochaines semaines. Rend le nombre de dates créées.
create or replace function private.prolonger_serie(p_serie uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v public.series;
  m public.sorties;
  d date;
  v_auj date := (now() at time zone 'Europe/Paris')::date;
  v_limite date := (now() at time zone 'Europe/Paris')::date + 56;
  n int := 0;
begin
  select * into v from public.series where id = p_serie and active for update;
  if not found then
    return 0;
  end if;
  m := jsonb_populate_record(null::public.sorties, v.modele);
  d := v.derniere_date + v.rythme;
  -- Si la tâche de nuit n'a pas tourné pendant un moment, on ne crée pas de dates déjà passées.
  while d < v_auj loop
    d := d + v.rythme;
  end loop;
  while d <= v_limite and n < 10 loop
    insert into public.sorties (
      titre, sport, distance, elevation, allure, niveau, lieu, date_sortie, heure, participants_max,
      description, lieu_rencontre, latitude, longitude, createur_id, created_at, genre_requis, serie_id
    ) values (
      m.titre, m.sport, m.distance, m.elevation, m.allure, m.niveau, m.lieu, to_char(d, 'DD/MM/YYYY'), m.heure, m.participants_max,
      m.description, m.lieu_rencontre, m.latitude, m.longitude, v.createur_id, now(), coalesce(m.genre_requis, 'mixte'), v.id
    );
    n := n + 1;
    update public.series set derniere_date = d where id = v.id;
    d := d + v.rythme;
  end loop;
  return n;
end;
$$;

revoke all on function private.prolonger_serie(uuid) from public;

-- Pour la tâche de nuit : prolonge toutes les séries actives.
create or replace function private.prolonger_series()
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  s record;
  n int := 0;
begin
  for s in select id from public.series where active loop
    begin
      n := n + private.prolonger_serie(s.id);
    exception when others then
      raise warning 'Série % non prolongée : %', s.id, sqlerrm;
    end;
  end loop;
  return n;
end;
$$;

revoke all on function private.prolonger_series() from public;

-- ─── Ce que l'app appelle ─────────────────────────────────────────────────────

-- Transforme une sortie qu'on vient de publier en série, et crée ses dates suivantes. Rend l'id de la série.
create or replace function public.creer_serie(p_sortie uuid, p_rythme int)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  s public.sorties;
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
  insert into public.series (createur_id, rythme, modele, derniere_date)
    values (s.createur_id, p_rythme, to_jsonb(s) - array['id', 'date_sortie', 'created_at', 'serie_id'], to_date(s.date_sortie, 'DD/MM/YYYY'))
    returning id into v_id;
  update public.sorties set serie_id = v_id where id = p_sortie;
  perform private.prolonger_serie(v_id);
  return v_id;
end;
$$;

revoke all on function public.creer_serie(uuid, int) from public, anon;
grant execute on function public.creer_serie(uuid, int) to authenticated;

-- Arrête une série et supprime ses dates à venir (avec leurs inscriptions et leurs messages). Rend le nombre de dates supprimées.
create or replace function public.annuler_serie(p_serie uuid)
returns int
language plpgsql security definer set search_path = ''
as $$
declare
  v_ids uuid[];
begin
  if not exists (
    select 1 from public.series
    where id = p_serie and (createur_id = (select auth.uid()) or private.est_admin())
  ) then
    raise exception 'Série introuvable';
  end if;
  update public.series set active = false where id = p_serie;
  select coalesce(array_agg(id), '{}') into v_ids
    from public.sorties
    where serie_id = p_serie
      and to_timestamp(date_sortie || ' ' || coalesce(nullif(heure, ''), '09:00'), 'DD/MM/YYYY HH24:MI')::timestamp
          > (now() at time zone 'Europe/Paris');
  delete from public.participations where sortie_id = any (v_ids);
  delete from public.messages where sortie_id = any (v_ids);
  delete from public.sorties where id = any (v_ids);
  return coalesce(array_length(v_ids, 1), 0);
end;
$$;

revoke all on function public.annuler_serie(uuid) from public, anon;
grant execute on function public.annuler_serie(uuid) to authenticated;

-- ─── L'alerte « une sortie qui te correspond » ────────────────────────────────

-- Une seule alerte par série : pour la première date, publiée comme une sortie normale.
-- Les dates créées ensuite (serie_id déjà rempli) ne préviennent personne, et ne comptent pas dans l'anti-spam.
create or replace function private.notifier_nouvelle_sortie()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_debut timestamp;
  v_heure int;
  v_jour int;
  v_titre text;
  v_corps text;
  v_messages jsonb;
begin
  if new.serie_id is not null then
    return new;
  end if;

  -- date_sortie est un texte JJ/MM/AAAA, heure un texte HH:MM.
  v_debut := to_timestamp(new.date_sortie || ' ' || coalesce(nullif(new.heure, ''), '09:00'), 'DD/MM/YYYY HH24:MI')::timestamp;
  if v_debut < (now() at time zone 'Europe/Paris') then
    return new;
  end if;

  -- Quelqu'un qui crée plus de cinq sorties en une heure ne déclenche plus d'alerte.
  if (select count(*) from public.sorties s
      where s.createur_id = new.createur_id and s.created_at > now() - interval '1 hour'
        and s.serie_id is null) > 5 then
    return new;
  end if;

  v_heure := extract(hour from v_debut);
  v_jour := extract(dow from v_debut);
  v_titre := 'Nouvelle sortie ' || case new.sport when 'vtt' then 'VTT' else coalesce(new.sport, '') end;
  v_corps := coalesce(nullif(new.titre, ''), 'Une sortie te correspond') || ', '
    || (array['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'])[v_jour + 1] || ' '
    || extract(day from v_debut)::int || ' '
    || (array['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'])[extract(month from v_debut)::int]
    || ' à ' || v_heure || ' h' || case when extract(minute from v_debut) > 0 then ' ' || to_char(v_debut, 'MI') else '' end || '.';

  select jsonb_agg(jsonb_build_object(
      'to', x.token, 'title', v_titre, 'body', v_corps, 'sound', 'default', 'channelId', 'default',
      'data', jsonb_build_object('type', 'sortie', 'sortie_id', new.id)
    ))
    into v_messages
    from (
      select distinct t.token
      from public.profiles p
      join public.push_tokens t on t.user_id = p.id
      where p.id <> new.createur_id
        and p.alertes_sorties
        -- Le sport et le niveau. Les anciens profils n'ont qu'un sport.
        and case when jsonb_array_length(p.sports) > 0
              then p.sports @> jsonb_build_array(jsonb_build_object('sport', new.sport, 'niveau', new.niveau))
              else p.sport_principal = new.sport and p.niveau = new.niveau
            end
        -- Les créneaux. Sans créneau choisi, tout convient.
        and (
          coalesce(p.creneaux, '') !~ '"(matin|aprem|soir|weekend)"'
          or (v_heure < 12 and p.creneaux like '%"matin"%')
          or (v_heure between 12 and 17 and p.creneaux like '%"aprem"%')
          or (v_heure >= 18 and p.creneaux like '%"soir"%')
          or (v_jour in (0, 6) and p.creneaux like '%"weekend"%')
        )
        -- Les sorties réservées.
        and (
          coalesce(new.genre_requis, 'mixte') not in ('femmes', 'hommes')
          or (new.genre_requis = 'femmes' and p.genre = 'femme')
          or (new.genre_requis = 'hommes' and p.genre = 'homme')
        )
        and not exists (
          select 1 from public.blocked_users b
          where (b.blocker_id = p.id and b.blocked_id = new.createur_id)
             or (b.blocker_id = new.createur_id and b.blocked_id = p.id)
        )
      -- Le service d'Expo accepte cent notifications par envoi.
      limit 100
    ) x;

  if v_messages is not null then
    perform net.http_post(
      url := 'https://exp.host/--/api/v2/push/send',
      headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'),
      body := v_messages
    );
  end if;
  return new;
exception when others then
  raise warning 'Alerte de nouvelle sortie non envoyée : %', sqlerrm;
  return new;
end;
$$;

revoke all on function private.notifier_nouvelle_sortie() from public;

-- ─── La tâche de nuit ─────────────────────────────────────────────────────────

-- pg_cron : le planificateur de tâches de Supabase (gratuit). Chaque nuit à 3 h (heure de Paris en hiver).
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;

select cron.schedule('makker-prolonger-series', '0 2 * * *', $$select private.prolonger_series()$$);
