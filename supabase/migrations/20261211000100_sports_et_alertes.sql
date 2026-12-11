-- Un niveau par sport, et une alerte quand une nouvelle sortie correspond.
--
-- 1. Le profil peut contenir plusieurs sports, avec un niveau pour chacun.
-- 2. Chacun peut couper l'alerte « Sorties qui me correspondent » (activée par défaut).
-- 3. À chaque nouvelle sortie, la base prévient les personnes qui ont ce sport, à ce niveau, et qui sortent à ce
--    moment-là. Jamais l'organisateur, ni quelqu'un qui l'a bloqué ou qu'il a bloqué.
--
-- Aucune donnée existante n'est modifiée. Si l'envoi échoue, la sortie est quand même créée.

alter table public.profiles
  add column if not exists sports jsonb not null default '[]'::jsonb,
  add column if not exists alertes_sorties boolean not null default true;

alter table public.profiles drop constraint if exists profiles_sports_liste;
alter table public.profiles add constraint profiles_sports_liste check (jsonb_typeof(sports) = 'array');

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
  -- date_sortie est un texte JJ/MM/AAAA, heure un texte HH:MM.
  v_debut := to_timestamp(new.date_sortie || ' ' || coalesce(nullif(new.heure, ''), '09:00'), 'DD/MM/YYYY HH24:MI')::timestamp;
  if v_debut < (now() at time zone 'Europe/Paris') then
    return new;
  end if;

  -- Quelqu'un qui crée plus de cinq sorties en une heure ne déclenche plus d'alerte.
  if (select count(*) from public.sorties s
      where s.createur_id = new.createur_id and s.created_at > now() - interval '1 hour') > 5 then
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

drop trigger if exists on_nouvelle_sortie on public.sorties;
create trigger on_nouvelle_sortie
  after insert on public.sorties
  for each row execute function private.notifier_nouvelle_sortie();
