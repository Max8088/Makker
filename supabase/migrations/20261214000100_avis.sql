-- Avis envoyés depuis Réglages > Donner mon avis.
-- Chacun peut envoyer le sien, seuls les admins les lisent. Personne ne les modifie ni ne les supprime depuis l'app.
-- Si la personne supprime son compte, l'avis reste, sans lien vers elle.

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid default auth.uid() references auth.users (id) on delete set null,
  message text not null check (char_length(btrim(message)) between 1 and 2000),
  version text check (char_length(version) <= 40),
  plateforme text check (plateforme in ('ios', 'android', 'web')),
  created_at timestamptz not null default now()
);

alter table public.feedback enable row level security;

revoke all on public.feedback from anon;
revoke all on public.feedback from authenticated;
grant insert (message, version, plateforme) on public.feedback to authenticated;
grant select on public.feedback to authenticated;

drop policy if exists "feedback : envoyer le sien" on public.feedback;
create policy "feedback : envoyer le sien"
  on public.feedback for insert to authenticated
  with check (user_id = (select auth.uid()));

drop policy if exists "feedback : lu par les admins" on public.feedback;
create policy "feedback : lu par les admins"
  on public.feedback for select to authenticated
  using (private.est_admin());

create index if not exists feedback_created_idx on public.feedback (created_at desc);
