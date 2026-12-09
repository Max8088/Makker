-- Structure de la base telle qu'elle existait en production le 10/12/2026,
-- reconstruite depuis le catalogue Postgres (lecture seule).
--
-- DÉJÀ EN PLACE EN PRODUCTION : ce fichier ne doit pas être rejoué sur la base
-- de production. Il sert de point de départ à l'historique des migrations et
-- permet de recréer une base de test.
--
-- La clé secrète présente dans deux fonctions a été retirée du fichier
-- (<CLE_RETIREE_DU_DEPOT>). La migration 20261210000300 la déplace dans le Vault.

create table if not exists public.blocked_users (
  id uuid not null default gen_random_uuid(),
  blocker_id uuid not null,
  blocked_id uuid not null,
  created_at timestamp with time zone default now()
);

create table if not exists public.conversation_reads (
  id uuid not null default gen_random_uuid(),
  sortie_id uuid,
  user_id uuid,
  last_read_at timestamp with time zone default now()
);

create table if not exists public.direct_messages (
  id uuid not null default gen_random_uuid(),
  sender_id uuid not null,
  receiver_id uuid not null,
  contenu text,
  media_url text,
  media_type text,
  deleted boolean default false,
  created_at timestamp with time zone default now()
);

create table if not exists public.direct_reads (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  partner_id uuid not null,
  last_read_at timestamp with time zone default now()
);

create table if not exists public.messages (
  id uuid not null default gen_random_uuid(),
  sortie_id uuid default gen_random_uuid(),
  user_id uuid default gen_random_uuid(),
  contenu text,
  created_at timestamp with time zone not null default now(),
  media_url text,
  media_type text,
  deleted boolean default false
);

create table if not exists public.notifications (
  id uuid not null default gen_random_uuid(),
  user_id uuid not null,
  type text not null,
  actor_id uuid,
  sortie_id uuid,
  partnership_id uuid,
  read boolean default false,
  handled boolean default false,
  created_at timestamp with time zone default now()
);

create table if not exists public.participations (
  id uuid not null default gen_random_uuid(),
  sortie_id uuid default gen_random_uuid(),
  user_id uuid default gen_random_uuid(),
  created_at timestamp with time zone not null default now()
);

create table if not exists public.partnerships (
  id uuid not null default gen_random_uuid(),
  requester_id uuid not null,
  addressee_id uuid not null,
  status text not null default 'pending'::text,
  created_at timestamp with time zone default now(),
  updated_at timestamp with time zone default now()
);

create table if not exists public.profiles (
  id uuid not null default gen_random_uuid(),
  prenom text not null,
  nom text,
  ville text,
  sport_principal text,
  niveau text,
  avatar_url text,
  created_at timestamp with time zone default now(),
  creneaux text,
  is_admin boolean default false,
  onboarding_completed boolean default false,
  genre text default 'non_precise'::text
);

create table if not exists public.push_tokens (
  id uuid not null default gen_random_uuid(),
  user_id uuid,
  token text not null,
  updated_at timestamp with time zone default now()
);

create table if not exists public.reports (
  id uuid not null default gen_random_uuid(),
  reporter_id uuid not null,
  message_id uuid,
  sortie_id uuid,
  reported_user_id uuid,
  reason text,
  created_at timestamp with time zone default now()
);

create table if not exists public.sorties (
  id uuid not null default gen_random_uuid(),
  titre text not null,
  sport text,
  distance text,
  elevation text,
  allure text,
  niveau text,
  lieu text,
  date_sortie text,
  heure text,
  participants_max integer,
  description text,
  lieu_rencontre text,
  latitude double precision,
  longitude double precision,
  createur_id uuid default gen_random_uuid(),
  created_at timestamp with time zone,
  genre_requis text default 'mixte'::text
);

alter table public.blocked_users add constraint blocked_users_blocker_id_blocked_id_key UNIQUE (blocker_id, blocked_id);

alter table public.blocked_users add constraint blocked_users_pkey PRIMARY KEY (id);

alter table public.conversation_reads add constraint conversation_reads_pkey PRIMARY KEY (id);

alter table public.conversation_reads add constraint conversation_reads_sortie_id_user_id_key UNIQUE (sortie_id, user_id);

alter table public.direct_messages add constraint direct_messages_pkey PRIMARY KEY (id);

alter table public.direct_reads add constraint direct_reads_pkey PRIMARY KEY (id);

alter table public.direct_reads add constraint direct_reads_user_id_partner_id_key UNIQUE (user_id, partner_id);

alter table public.messages add constraint messages_pkey PRIMARY KEY (id);

alter table public.notifications add constraint notifications_pkey PRIMARY KEY (id);

alter table public.participations add constraint participations_pkey PRIMARY KEY (id);

alter table public.partnerships add constraint partnerships_pkey PRIMARY KEY (id);

alter table public.partnerships add constraint partnerships_requester_id_addressee_id_key UNIQUE (requester_id, addressee_id);

alter table public.profiles add constraint profiles_pkey PRIMARY KEY (id);

alter table public.push_tokens add constraint push_tokens_pkey PRIMARY KEY (id);

alter table public.push_tokens add constraint push_tokens_user_id_key UNIQUE (user_id);

alter table public.reports add constraint reports_pkey PRIMARY KEY (id);

alter table public.sorties add constraint sorties_pkey PRIMARY KEY (id);

alter table public.blocked_users add constraint blocked_users_blocked_id_fkey FOREIGN KEY (blocked_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.blocked_users add constraint blocked_users_blocker_id_fkey FOREIGN KEY (blocker_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.conversation_reads add constraint conversation_reads_sortie_id_fkey FOREIGN KEY (sortie_id) REFERENCES sorties(id) ON DELETE CASCADE;

alter table public.conversation_reads add constraint conversation_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.direct_messages add constraint direct_messages_receiver_id_fkey FOREIGN KEY (receiver_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.direct_messages add constraint direct_messages_sender_id_fkey FOREIGN KEY (sender_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.direct_reads add constraint direct_reads_partner_id_fkey FOREIGN KEY (partner_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.direct_reads add constraint direct_reads_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_partnership_id_fkey FOREIGN KEY (partnership_id) REFERENCES partnerships(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_sortie_id_fkey FOREIGN KEY (sortie_id) REFERENCES sorties(id) ON DELETE CASCADE;

alter table public.notifications add constraint notifications_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.partnerships add constraint partnerships_addressee_id_fkey FOREIGN KEY (addressee_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.partnerships add constraint partnerships_requester_id_fkey FOREIGN KEY (requester_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.push_tokens add constraint push_tokens_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE CASCADE;

alter table public.reports add constraint reports_reporter_id_fkey FOREIGN KEY (reporter_id) REFERENCES auth.users(id) ON DELETE CASCADE;

CREATE INDEX idx_dm_pair ON public.direct_messages USING btree (sender_id, receiver_id);

CREATE INDEX idx_dm_receiver ON public.direct_messages USING btree (receiver_id);

CREATE INDEX idx_dm_sender ON public.direct_messages USING btree (sender_id);

CREATE INDEX idx_notifications_user ON public.notifications USING btree (user_id, created_at DESC);

CREATE INDEX idx_partnerships_addressee ON public.partnerships USING btree (addressee_id);

CREATE INDEX idx_partnerships_requester ON public.partnerships USING btree (requester_id);

CREATE OR REPLACE FUNCTION public.notify_new_message_fn()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  perform net.http_post(
    url := 'https://cabsrxleafmowciqttmb.supabase.co/functions/v1/notify-new-message',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <CLE_RETIREE_DU_DEPOT>'
    ),
    body := jsonb_build_object('record', row_to_json(NEW))
  );
  return NEW;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_new_participant_fn()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  perform net.http_post(
    url := 'https://cabsrxleafmowciqttmb.supabase.co/functions/v1/notify-new-participant',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer <CLE_RETIREE_DU_DEPOT>'
    ),
    body := jsonb_build_object('record', row_to_json(NEW))
  );
  return NEW;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_partner_accepted()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  if NEW.status = 'accepted' and OLD.status = 'pending' then
    insert into notifications (user_id, type, actor_id, partnership_id)
    values (NEW.requester_id, 'partner_accepted', NEW.addressee_id, NEW.id);
  end if;
  return NEW;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_partner_request()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
begin
  if NEW.status = 'pending' then
    insert into notifications (user_id, type, actor_id, partnership_id)
    values (NEW.addressee_id, 'partner_request', NEW.requester_id, NEW.id);
  end if;
  return NEW;
end;
$function$
;

CREATE OR REPLACE FUNCTION public.notify_sortie_participant()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
AS $function$
declare
  createur uuid;
begin
  select createur_id into createur from sorties where id = NEW.sortie_id;
  -- On ne notifie pas si le créateur rejoint sa propre sortie
  if createur is not null and createur <> NEW.user_id then
    insert into notifications (user_id, type, actor_id, sortie_id)
    values (createur, 'new_participant', NEW.user_id, NEW.sortie_id);
  end if;
  return NEW;
end;
$function$
;

CREATE TRIGGER on_new_message AFTER INSERT ON public.messages FOR EACH ROW EXECUTE FUNCTION notify_new_message_fn();

CREATE TRIGGER on_new_participant AFTER INSERT ON public.participations FOR EACH ROW EXECUTE FUNCTION notify_new_participant_fn();

CREATE TRIGGER on_partner_accepted AFTER UPDATE ON public.partnerships FOR EACH ROW EXECUTE FUNCTION notify_partner_accepted();

CREATE TRIGGER on_partner_request AFTER INSERT ON public.partnerships FOR EACH ROW EXECUTE FUNCTION notify_partner_request();

CREATE TRIGGER on_sortie_participant AFTER INSERT ON public.participations FOR EACH ROW EXECUTE FUNCTION notify_sortie_participant();

create policy "Allow read 1oj01fe_0" on storage.objects as permissive for select to public using (true);

create policy "Allow update 1oj01fe_0" on storage.objects as permissive for update to public using (true);

create policy "Allow update 1oj01fe_1" on storage.objects as permissive for select to public using (true);

create policy "Allow upload 1oj01fe_0" on storage.objects as permissive for insert to public with check (true);

insert into storage.buckets (id, name, public) values ('avatars', 'avatars', true) on conflict (id) do nothing;

insert into storage.buckets (id, name, public) values ('ride-media', 'ride-media', true) on conflict (id) do nothing;

alter publication supabase_realtime add table public.messages;
