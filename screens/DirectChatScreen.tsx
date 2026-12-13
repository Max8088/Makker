import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, StyleSheet, View } from 'react-native';
import { Avatar } from '../components/Avatars';
import { useBarreMasquee } from '../components/BarreOnglets';
import BarreEtat from '../components/BarreEtat';
import Discussion from '../components/chat/Discussion';
import EnteteChat from '../components/chat/EnteteChat';
import SwipeBack from '../components/SwipeBack';
import { useConversationOuverte } from '../lib/conversationOuverte';
import { ESPACE_MEDIAS, formatMedia, fusionner, marquerPriveLu, messagePrive, type MessageChat, type TypeMedia } from '../lib/messagerie';
import { signalerProfil } from '../lib/profils';
import { avecDelai, type Personne } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { envoyerFichier } from '../lib/upload';
import { useCouleurs } from '../theme';
import PublicProfileScreen from './PublicProfileScreen';

type Props = {
  partner: Personne;
  onBack: () => void;
  /** Vrai si on arrive du profil de cette personne : inutile de l'ouvrir à nouveau. */
  depuisProfil?: boolean;
};

/** Une conversation privée, à deux. */
export default function DirectChatScreen({ partner, onBack, depuisProfil }: Props) {
  const c = useCouleurs();
  useBarreMasquee();
  useConversationOuverte(partner.id);
  const [messages, setMessages] = useState<MessageChat[]>([]);
  const [moi, setMoi] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [envoiMedia, setEnvoiMedia] = useState(false);
  const [profil, setProfil] = useState(false);
  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      const id = session?.user?.id;
      if (!id) return;
      if (monte.current) setMoi(id);
      const { data, error } = await avecDelai(Promise.resolve(supabase.from('direct_messages').select('*')
        .or(`and(sender_id.eq.${id},receiver_id.eq.${partner.id}),and(sender_id.eq.${partner.id},receiver_id.eq.${id})`)
        .order('created_at', { ascending: true })));
      if (error) throw error;
      if (!monte.current) return;
      setMessages(f => [...(data ?? []).map(messagePrive), ...f.filter(m => m.id.startsWith('temp-'))]);
      marquerPriveLu(partner.id, id);
    } catch (e) {
      console.error('Erreur chargement de la conversation:', e);
    } finally {
      if (monte.current) setChargement(false);
    }
  }, [partner.id]);

  useEffect(() => { charger(); }, [charger]);

  useEffect(() => {
    const s = AppState.addEventListener('change', e => { if (e === 'active') charger(); });
    return () => s.remove();
  }, [charger]);

  useEffect(() => {
    if (!moi) return;
    const canal = supabase.channel(`dm-${[moi, partner.id].sort().join('-')}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'direct_messages', filter: `sender_id=eq.${partner.id}` }, ({ new: l }) => {
        if (!monte.current || l.receiver_id !== moi) return;
        setMessages(f => fusionner(f, messagePrive(l)));
        marquerPriveLu(partner.id, moi);
      })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [moi, partner.id]);

  const inserer = async (ligne: Record<string, unknown>) => {
    const { data, error } = await avecDelai(Promise.resolve(
      supabase.from('direct_messages').insert({ sender_id: moi, receiver_id: partner.id, ...ligne }).select().single()), 15000);
    if (error) throw error;
    if (monte.current) setMessages(f => fusionner(f, messagePrive(data)));
    marquerPriveLu(partner.id, moi!);
  };

  const echec = (e: any) => {
    console.error('Erreur envoi:', e);
    // 42501 : la base refuse l'envoi à cette personne.
    if (e?.code === '42501') Alert.alert('Message non envoyé', `Tu pourras écrire à ${partner.prenom} quand vous aurez une sortie en commun.`);
    else Alert.alert('Message non envoyé', 'Vérifie ta connexion et réessaie.');
  };

  const envoyer = async (contenu: string) => {
    if (!moi) return;
    const provisoire: MessageChat = { id: `temp-${Date.now()}`, auteur: moi, contenu, created_at: new Date().toISOString() };
    setMessages(f => [...f, provisoire]);
    try {
      await inserer({ contenu });
    } catch (e) {
      if (monte.current) setMessages(f => f.filter(m => m.id !== provisoire.id));
      echec(e);
    }
  };

  const envoyerMedia = async (uri: string, type: TypeMedia) => {
    if (!moi) return;
    setEnvoiMedia(true);
    try {
      const { ext, mime } = formatMedia(uri, type);
      const media_url = await envoyerFichier(ESPACE_MEDIAS, `dm/${moi}_${Date.now()}.${ext}`, uri, mime);
      await inserer({ contenu: type === 'image' ? '📷 Photo' : '🎥 Vidéo', media_url, media_type: type });
    } catch (e) {
      echec(e);
    } finally {
      if (monte.current) setEnvoiMedia(false);
    }
  };

  const supprimer = (m: MessageChat) => {
    Alert.alert('Supprimer ce message ?', `${partner.prenom} verra « Message supprimé ».`, [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('direct_messages').update({ deleted: true }).eq('id', m.id);
          if (error) {
            console.error('Erreur suppression:', error);
            Alert.alert('Suppression impossible', 'Vérifie ta connexion et réessaie.');
            return;
          }
          if (monte.current) setMessages(f => f.map(x => (x.id === m.id ? { ...x, deleted: true } : x)));
        },
      },
    ]);
  };

  const signaler = (m: MessageChat) => {
    Alert.alert('Signaler ce message', 'Pour quelle raison ? Le message sera transmis à notre équipe.', [
      ...['Contenu offensant', 'Harcèlement', 'Spam', 'Autre'].map(r => ({
        text: r, onPress: () => {
          signalerProfil(partner.id, moi!, r, m.media_url ?? m.contenu)
            .then(() => Alert.alert('Merci', 'Notre équipe examinera ce message sous 24 h et prendra les mesures nécessaires.'))
            .catch(e => {
              console.error('Erreur signalement:', e);
              Alert.alert('Signalement impossible', 'Vérifie ta connexion et réessaie.');
            });
        },
      })),
      { text: 'Annuler', style: 'cancel' as const },
    ]);
  };

  const voirProfil = () => {
    Keyboard.dismiss();
    if (depuisProfil) onBack();
    else setProfil(true);
  };

  return (
    // Transparent : pendant le glissement de retour, on voit la page d'en dessous.
    <View style={{ flex: 1 }}>
      {!profil && <BarreEtat surFondClair={!c.sombre} />}
      <SwipeBack onSwipeBack={onBack}>
        <Discussion
          entete={<EnteteChat titre={partner.prenom} detail="Voir le profil" visages={<Avatar personne={partner} taille={38} />} onRetour={onBack} onTitre={voirProfil} />}
          messages={messages} chargement={chargement} moi={moi} personnes={{ [partner.id]: partner }} envoiMedia={envoiMedia}
          invitation={`Écris ton premier message à ${partner.prenom}.`}
          onEnvoyer={envoyer} onMedia={envoyerMedia} onSupprimer={supprimer} onSignaler={signaler} onProfil={voirProfil}
        />
      </SwipeBack>
      {profil && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <PublicProfileScreen userId={partner.id} onBack={() => setProfil(false)} />
        </View>
      )}
    </View>
  );
}
