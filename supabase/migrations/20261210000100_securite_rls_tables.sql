-- Sécurité des données : active la RLS (règles d'accès ligne par ligne) sur les
-- 12 tables et définit qui peut lire ou modifier quoi.
--
-- Principe : un visiteur non connecté ne voit rien. Un membre connecté voit ce
-- dont l'app a besoin (sorties, profils, participants) et ne modifie que ses
-- propres données. Les admins (profiles.is_admin) gardent leurs droits de
-- modération. Les triggers et les Edge Functions ne sont pas concernés
-- (ils tournent avec des droits d'administration).
--
-- Compatible avec la version publiée de l'app et avec le code de la PR #1.

-- ─── Fonctions d'aide (schéma privé, non exposé par l'API) ────────────────────

create schema if not exists private;
grant usage on schema private to anon, authenticated;

-- L'utilisateur connecté est-il admin ?
create or replace function private.est_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(
    (select p.is_admin from public.profiles p where p.id = (select auth.uid())),
    false
  );
$$;

-- L'utilisateur connecté est-il créateur ou participant de cette sortie ?
create or replace function private.est_membre_sortie(p_sortie_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
      select 1 from public.sorties s
      where s.id = p_sortie_id and s.createur_id = (select auth.uid())
    )
    or exists (
      select 1 from public.participations p
      where p.sortie_id = p_sortie_id and p.user_id = (select auth.uid())
    );
$$;

-- L'utilisateur connecté a-t-il créé cette sortie ?
create or replace function private.est_createur_sortie(p_sortie_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.sorties s
    where s.id = p_sortie_id and s.createur_id = (select auth.uid())
  );
$$;

-- Ces deux personnes sont-elles partenaires (demande acceptée) ?
create or replace function private.sont_partenaires(p_a uuid, p_b uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.partnerships pa
    where pa.status = 'accepted'
      and ((pa.requester_id = p_a and pa.addressee_id = p_b)
        or (pa.requester_id = p_b and pa.addressee_id = p_a))
  );
$$;

-- Inscription par email : quand la confirmation par email est active, l'app
-- crée le profil juste après l'inscription, avant d'avoir une session. On
-- l'autorise seulement pour un compte créé il y a moins de 15 minutes et qui
-- n'a pas encore de profil.
create or replace function private.peut_creer_profil(p_id uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
      select 1 from auth.users u
      where u.id = p_id and u.created_at > now() - interval '15 minutes'
    )
    and not exists (select 1 from public.profiles p where p.id = p_id);
$$;

revoke all on function private.est_admin() from public;
revoke all on function private.est_membre_sortie(uuid) from public;
revoke all on function private.est_createur_sortie(uuid) from public;
revoke all on function private.sont_partenaires(uuid, uuid) from public;
revoke all on function private.peut_creer_profil(uuid) from public;
grant execute on function private.est_admin() to authenticated;
grant execute on function private.est_membre_sortie(uuid) to authenticated;
grant execute on function private.est_createur_sortie(uuid) to authenticated;
grant execute on function private.sont_partenaires(uuid, uuid) to authenticated;
grant execute on function private.peut_creer_profil(uuid) to anon, authenticated;

-- ─── Personne ne peut se donner le rôle admin depuis l'app ────────────────────

create or replace function private.proteger_is_admin()
returns trigger
language plpgsql set search_path = ''
as $$
begin
  if current_user in ('anon', 'authenticated') then
    if tg_op = 'INSERT' then
      new.is_admin := false;
    elsif new.is_admin is distinct from old.is_admin then
      new.is_admin := old.is_admin;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists proteger_is_admin on public.profiles;
create trigger proteger_is_admin
  before insert or update on public.profiles
  for each row execute function private.proteger_is_admin();

-- ─── Activation de la RLS ─────────────────────────────────────────────────────

alter table public.profiles           enable row level security;
alter table public.sorties            enable row level security;
alter table public.participations     enable row level security;
alter table public.messages           enable row level security;
alter table public.conversation_reads enable row level security;
alter table public.direct_messages    enable row level security;
alter table public.direct_reads       enable row level security;
alter table public.notifications      enable row level security;
alter table public.partnerships       enable row level security;
alter table public.push_tokens        enable row level security;
alter table public.blocked_users      enable row level security;
alter table public.reports            enable row level security;

-- Droits inutiles à l'app (vider une table, créer des triggers, etc.)
revoke truncate, trigger, references on all tables in schema public from anon, authenticated;

-- ─── profiles ─────────────────────────────────────────────────────────────────

create policy "profils : lecture par les membres"
  on public.profiles for select to authenticated
  using (true);

create policy "profils : création de son propre profil"
  on public.profiles for insert to anon, authenticated
  with check (
    id = (select auth.uid())
    or ((select auth.uid()) is null and private.peut_creer_profil(id))
  );

create policy "profils : modification de son propre profil"
  on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "profils : suppression par soi-même ou un admin"
  on public.profiles for delete to authenticated
  using (id = (select auth.uid()) or private.est_admin());

-- ─── sorties ──────────────────────────────────────────────────────────────────

create policy "sorties : lecture par les membres"
  on public.sorties for select to authenticated
  using (true);

create policy "sorties : création à son nom"
  on public.sorties for insert to authenticated
  with check (createur_id = (select auth.uid()));

create policy "sorties : modification par le créateur ou un admin"
  on public.sorties for update to authenticated
  using (createur_id = (select auth.uid()) or private.est_admin())
  with check (createur_id = (select auth.uid()) or private.est_admin());

create policy "sorties : suppression par le créateur ou un admin"
  on public.sorties for delete to authenticated
  using (createur_id = (select auth.uid()) or private.est_admin());

-- ─── participations ───────────────────────────────────────────────────────────

create policy "participations : lecture par les membres"
  on public.participations for select to authenticated
  using (true);

create policy "participations : s'inscrire soi-même"
  on public.participations for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "participations : se retirer, ou retrait par le créateur ou un admin"
  on public.participations for delete to authenticated
  using (
    user_id = (select auth.uid())
    or private.est_createur_sortie(sortie_id)
    or private.est_admin()
  );

-- ─── messages (chat de groupe d'une sortie) ───────────────────────────────────

create policy "messages : lecture par les membres de la sortie"
  on public.messages for select to authenticated
  using (private.est_membre_sortie(sortie_id) or private.est_admin());

-- Les messages « système » (« X a rejoint l'aventure », « La sortie est
-- terminée ») sont envoyés par l'app au nom de l'utilisateur 0000…
create policy "messages : envoi par un membre de la sortie"
  on public.messages for insert to authenticated
  with check (
    private.est_membre_sortie(sortie_id)
    and (
      user_id = (select auth.uid())
      or user_id = '00000000-0000-0000-0000-000000000000'::uuid
    )
  );

create policy "messages : suppression (masquage) par l'auteur ou un admin"
  on public.messages for update to authenticated
  using (user_id = (select auth.uid()) or private.est_admin())
  with check (user_id = (select auth.uid()) or private.est_admin());

create policy "messages : effacement définitif par un admin"
  on public.messages for delete to authenticated
  using (private.est_admin());

-- ─── conversation_reads (« lu jusqu'à » du chat de groupe) ────────────────────

create policy "lectures de groupe : les siennes uniquement"
  on public.conversation_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ─── direct_messages (messages privés entre partenaires) ──────────────────────

create policy "messages privés : lecture par l'expéditeur et le destinataire"
  on public.direct_messages for select to authenticated
  using (sender_id = (select auth.uid()) or receiver_id = (select auth.uid()));

create policy "messages privés : envoi à un partenaire"
  on public.direct_messages for insert to authenticated
  with check (
    sender_id = (select auth.uid())
    and private.sont_partenaires(sender_id, receiver_id)
  );

create policy "messages privés : suppression (masquage) par l'expéditeur"
  on public.direct_messages for update to authenticated
  using (sender_id = (select auth.uid()))
  with check (sender_id = (select auth.uid()));

-- ─── direct_reads (« lu jusqu'à » des messages privés) ────────────────────────

create policy "lectures privées : les siennes uniquement"
  on public.direct_reads for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ─── notifications (créées uniquement par les triggers de la base) ────────────

create policy "notifications : lecture des siennes"
  on public.notifications for select to authenticated
  using (user_id = (select auth.uid()));

create policy "notifications : marquer les siennes comme lues"
  on public.notifications for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "notifications : supprimer les siennes"
  on public.notifications for delete to authenticated
  using (user_id = (select auth.uid()));

-- ─── partnerships (demandes de partenaire) ────────────────────────────────────

-- Les partenariats acceptés sont visibles par les membres (le profil public
-- affiche le nombre de partenaires). Les demandes en attente ne sont visibles
-- que par les deux personnes concernées.
create policy "partenaires : lecture"
  on public.partnerships for select to authenticated
  using (
    status = 'accepted'
    or requester_id = (select auth.uid())
    or addressee_id = (select auth.uid())
  );

create policy "partenaires : envoyer une demande"
  on public.partnerships for insert to authenticated
  with check (
    requester_id = (select auth.uid())
    and addressee_id <> requester_id
    and status = 'pending'
  );

create policy "partenaires : accepter une demande reçue"
  on public.partnerships for update to authenticated
  using (addressee_id = (select auth.uid()))
  with check (addressee_id = (select auth.uid()) and addressee_id <> requester_id);

create policy "partenaires : retirer ou refuser"
  on public.partnerships for delete to authenticated
  using (requester_id = (select auth.uid()) or addressee_id = (select auth.uid()));

-- ─── push_tokens (jetons de notification) ─────────────────────────────────────

create policy "jetons de notification : les siens uniquement"
  on public.push_tokens for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- ─── blocked_users ────────────────────────────────────────────────────────────

create policy "blocages : lecture des siens"
  on public.blocked_users for select to authenticated
  using (blocker_id = (select auth.uid()));

create policy "blocages : bloquer quelqu'un"
  on public.blocked_users for insert to authenticated
  with check (blocker_id = (select auth.uid()) and blocked_id <> blocker_id);

create policy "blocages : débloquer"
  on public.blocked_users for delete to authenticated
  using (blocker_id = (select auth.uid()));

-- ─── reports (signalements) ───────────────────────────────────────────────────

create policy "signalements : envoi à son nom"
  on public.reports for insert to authenticated
  with check (reporter_id = (select auth.uid()));

create policy "signalements : lecture par les admins"
  on public.reports for select to authenticated
  using (private.est_admin());

create policy "signalements : suppression par les admins"
  on public.reports for delete to authenticated
  using (private.est_admin());

-- ─── Colonnes modifiables ─────────────────────────────────────────────────────

-- Les règles ci-dessus disent quelles LIGNES un membre peut modifier, pas quelles
-- COLONNES. Sans cette limite, on pourrait rediriger un message privé vers un
-- inconnu ou transformer une demande reçue en faux partenariat. On n'autorise que
-- les colonnes que l'app modifie réellement.
revoke update on public.messages, public.direct_messages, public.partnerships, public.notifications
  from anon, authenticated;
grant update (deleted)            on public.messages        to authenticated;
grant update (deleted)            on public.direct_messages to authenticated;
grant update (status, updated_at) on public.partnerships    to authenticated;
grant update (read, handled)      on public.notifications   to authenticated;

-- ─── Index pour que les règles restent rapides ────────────────────────────────

create index if not exists participations_sortie_user_idx on public.participations (sortie_id, user_id);
create index if not exists participations_user_idx on public.participations (user_id);
create index if not exists messages_sortie_created_idx on public.messages (sortie_id, created_at);
create index if not exists sorties_createur_idx on public.sorties (createur_id);
