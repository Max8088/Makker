import { serve } from 'https://deno.land/std@0.168.0/http/server.ts';
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
// Une inscription plus ancienne que ça ne déclenche plus de notification.
const MAX_AGE_MS = 5 * 60 * 1000;

serve(async (req) => {
  try {
    const payload = await req.json();
    const sent = payload.record;

    if (!sent?.id) return new Response('no record', { status: 200 });

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    );

    // Sécurité : on relit l'inscription en base au lieu de croire ce qui a été
    // envoyé. Une fausse inscription (inexistante ou ancienne) est ignorée.
    const { data: record } = await supabase
      .from('participations')
      .select('id, sortie_id, user_id, created_at')
      .eq('id', sent.id)
      .maybeSingle();

    if (!record || Date.now() - new Date(record.created_at).getTime() > MAX_AGE_MS) {
      return new Response('ignored', { status: 200 });
    }

    const { data: sortie } = await supabase
      .from('sorties')
      .select('id, titre, createur_id')
      .eq('id', record.sortie_id)
      .single();

    if (!sortie) return new Response('sortie not found', { status: 200 });

    if (record.user_id === sortie.createur_id) {
      return new Response('creator joined own sortie', { status: 200 });
    }

    const { data: participant } = await supabase
      .from('profiles')
      .select('prenom, nom')
      .eq('id', record.user_id)
      .single();

    const { data: tokenData } = await supabase
      .from('push_tokens')
      .select('token')
      .eq('user_id', sortie.createur_id)
      .single();

    if (!tokenData?.token) return new Response('no token for creator', { status: 200 });

    const prenom = participant?.prenom || 'Quelquun';
    const nom = participant?.nom || '';

    const message = {
      to: tokenData.token,
      title: 'Nouveau participant',
      body: prenom + ' ' + nom + ' a rejoint "' + sortie.titre + '"',
      sound: 'default',
      data: { sortie_id: record.sortie_id, type: 'participant' },
    };

    const response = await fetch(EXPO_PUSH_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Accept': 'application/json',
        'Accept-Encoding': 'gzip, deflate',
      },
      body: JSON.stringify(message),
    });

    const result = await response.json();
    console.log('Expo push result:', JSON.stringify(result));

    return new Response(JSON.stringify(result), { status: 200 });
  } catch (e) {
    console.error('Error:', e);
    return new Response(JSON.stringify({ error: String(e) }), { status: 500 });
  }
});
