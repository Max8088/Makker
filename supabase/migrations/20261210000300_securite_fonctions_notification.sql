-- Sécurité des fonctions de notification de la base.
--
-- 1. La clé secrète utilisée pour appeler les Edge Functions était écrite en
--    clair dans deux fonctions. Elle est copiée dans le Vault (le coffre-fort
--    chiffré de Supabase), puis les fonctions la lisent depuis le Vault.
--    La clé n'apparaît jamais dans ce fichier.
-- 2. Les cinq fonctions déclenchées par les triggers ne peuvent plus être
--    appelées directement depuis l'API.
-- 3. Leur « search_path » est fixé (bonne pratique recommandée par Supabase).
--
-- Le comportement des notifications ne change pas.

-- ─── 1. Clé dans le Vault ─────────────────────────────────────────────────────

do $$
declare
  cle text;
begin
  if not exists (select 1 from vault.secrets where name = 'notify_edge_function_key') then
    select (regexp_match(p.prosrc, 'Bearer ([^'']+)'))[1]
      into cle
      from pg_proc p
     where p.oid = 'public.notify_new_message_fn()'::regprocedure;

    if cle is null or cle = '' then
      raise exception 'Clé introuvable dans notify_new_message_fn : créer à la main le secret « notify_edge_function_key » dans le Vault, puis relancer.';
    end if;

    perform vault.create_secret(
      cle,
      'notify_edge_function_key',
      'Clé envoyée par les triggers aux Edge Functions de notification'
    );
  end if;
end;
$$;

create or replace function public.notify_new_message_fn()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  cle text;
begin
  select ds.decrypted_secret into cle
    from vault.decrypted_secrets ds
   where ds.name = 'notify_edge_function_key';

  perform net.http_post(
    url := 'https://cabsrxleafmowciqttmb.supabase.co/functions/v1/notify-new-message',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce(cle, '')
    ),
    body := jsonb_build_object('record', row_to_json(new))
  );
  return new;
end;
$$;

create or replace function public.notify_new_participant_fn()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  cle text;
begin
  select ds.decrypted_secret into cle
    from vault.decrypted_secrets ds
   where ds.name = 'notify_edge_function_key';

  perform net.http_post(
    url := 'https://cabsrxleafmowciqttmb.supabase.co/functions/v1/notify-new-participant',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || coalesce(cle, '')
    ),
    body := jsonb_build_object('record', row_to_json(new))
  );
  return new;
end;
$$;

-- ─── 2 et 3. Droits d'appel et search_path ────────────────────────────────────

alter function public.notify_partner_request()    set search_path = public, pg_temp;
alter function public.notify_partner_accepted()   set search_path = public, pg_temp;
alter function public.notify_sortie_participant() set search_path = public, pg_temp;

revoke execute on function public.notify_new_message_fn()     from public, anon, authenticated;
revoke execute on function public.notify_new_participant_fn() from public, anon, authenticated;
revoke execute on function public.notify_partner_request()    from public, anon, authenticated;
revoke execute on function public.notify_partner_accepted()   from public, anon, authenticated;
revoke execute on function public.notify_sortie_participant() from public, anon, authenticated;
