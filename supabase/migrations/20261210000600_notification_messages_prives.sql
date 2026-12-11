-- Notification sur le téléphone quand on reçoit un message privé.
--
-- À chaque message privé, la base prévient le service de notifications d'Expo (celui qui sert déjà
-- pour les groupes). Elle lui envoie le prénom de l'expéditeur et le début du message.
-- Pas besoin d'Edge Function : la base a déjà toutes les informations.
--
-- Si la notification échoue, le message est quand même enregistré.

create or replace function private.notifier_message_prive()
returns trigger
language plpgsql security definer set search_path = ''
as $$
declare
  v_jeton text;
  v_prenom text;
  v_texte text;
begin
  select t.token into v_jeton from public.push_tokens t where t.user_id = new.receiver_id;
  if v_jeton is null then
    return new;
  end if;

  select p.prenom into v_prenom from public.profiles p where p.id = new.sender_id;

  v_texte := case new.media_type
    when 'image' then 'Photo'
    when 'video' then 'Vidéo'
    else coalesce(new.contenu, '')
  end;
  if char_length(v_texte) > 120 then
    v_texte := left(v_texte, 119) || '…';
  end if;

  perform net.http_post(
    url := 'https://exp.host/--/api/v2/push/send',
    headers := jsonb_build_object('Content-Type', 'application/json', 'Accept', 'application/json'),
    body := jsonb_build_object(
      'to', v_jeton,
      'title', coalesce(nullif(v_prenom, ''), 'Nouveau message'),
      'body', v_texte,
      'sound', 'default',
      'channelId', 'default',
      'data', jsonb_build_object('type', 'prive', 'user_id', new.sender_id)
    )
  );
  return new;
exception when others then
  raise warning 'Notification de message privé non envoyée : %', sqlerrm;
  return new;
end;
$$;

revoke all on function private.notifier_message_prive() from public;

drop trigger if exists on_message_prive on public.direct_messages;
create trigger on_message_prive
  after insert on public.direct_messages
  for each row execute function private.notifier_message_prive();
