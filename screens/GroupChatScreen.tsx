import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AppState, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { PileAvatars } from '../components/Avatars';
import { useBarreMasquee } from '../components/BarreOnglets';
import BarreEtat from '../components/BarreEtat';
import Discussion from '../components/chat/Discussion';
import EnteteChat from '../components/chat/EnteteChat';
import PhotoCadree from '../components/PhotoCadree';
import SwipeBack from '../components/SwipeBack';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import {
  ESPACE_MEDIAS, SYSTEME, estMessageArrivee, estPassee, formatMedia, fusionner, marquerGroupeLu, messageDeGroupe,
  type MessageChat, type TypeMedia,
} from '../lib/messagerie';
import { useConversationOuverte } from '../lib/conversationOuverte';
import { photoDeSortie } from '../lib/photos';
import { ajouterInscrits, avecDelai, debutSortie, heureCourte, places, seRetirer, titreJour, titreSortie, type Personne, type Sortie, type SortieAffichee } from '../lib/sorties';
import { chargerRdv } from '../lib/rdv';
import { demanderSuppression } from '../lib/series';
import { supabase } from '../lib/supabase';
import { envoyerFichier } from '../lib/upload';
import { MARQUE, RAYONS, creerStyles, useCouleurs } from '../theme';
import PublicProfileScreen from './PublicProfileScreen';
import RideDetailScreen from './RideDetailScreen';

type Props = { sortie: Sortie; onBack: () => void };

/** La conversation de groupe d'une sortie. */
export default function GroupChatScreen({ sortie: brute, onBack }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  useBarreMasquee();
  useConversationOuverte(brute.id);

  const [sortie, setSortie] = useState<SortieAffichee>(() => ({ inscrits: [], ...brute, debut: debutSortie(brute) }));
  const [messages, setMessages] = useState<MessageChat[]>([]);
  const [personnes, setPersonnes] = useState<Record<string, Personne>>({});
  /** Le point de rendez-vous exact : on est dans le groupe, donc inscrit (ou organisateur). */
  const [rdvLieu, setRdvLieu] = useState<string | null>(null);
  useEffect(() => {
    let actif = true;
    chargerRdv(brute.id).then(r => { if (actif) setRdvLieu(r?.lieu || null); }).catch(e => console.error('Erreur point de départ:', e));
    return () => { actif = false; };
  }, [brute.id]);
  const [moi, setMoi] = useState<string | null>(null);
  const [chargement, setChargement] = useState(true);
  const [envoiMedia, setEnvoiMedia] = useState(false);
  const [profil, setProfil] = useState<string | null>(null);
  const [fiche, setFiche] = useState(false);

  const monte = useRef(true);
  const connues = useRef(new Set<string>());
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  /** Charge les prénoms et photos des auteurs qu'on ne connaît pas encore. */
  const connaitre = useCallback(async (ids: string[]) => {
    const nouveaux = [...new Set(ids)].filter(id => id !== SYSTEME && !connues.current.has(id));
    if (nouveaux.length === 0) return;
    nouveaux.forEach(id => connues.current.add(id));
    const { data, error } = await supabase.from('profiles').select('id, prenom, avatar_url').in('id', nouveaux);
    if (error) {
      nouveaux.forEach(id => connues.current.delete(id));
      console.error('Erreur profils:', error);
      return;
    }
    if (monte.current) setPersonnes(p => ({ ...p, ...Object.fromEntries((data ?? []).map(x => [x.id, x])) }));
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      const id = session?.user?.id ?? null;
      if (monte.current) setMoi(id);
      const [lignes, [complete]] = await avecDelai(Promise.all([
        supabase.from('messages').select('*').eq('sortie_id', brute.id).order('created_at', { ascending: true }),
        ajouterInscrits([brute]),
      ]));
      if (lignes.error) throw lignes.error;
      if (!monte.current) return;
      let fil = (lignes.data ?? []).map(messageDeGroupe);

      // Le lendemain de la sortie, un message invite le groupe à partager ses photos (une seule fois).
      if (estPassee(complete) && !fil.some(m => m.auteur === SYSTEME && !estMessageArrivee(m.contenu ?? ''))) {
        const { data, error } = await supabase.from('messages').insert({
          sortie_id: brute.id, user_id: SYSTEME, contenu: 'La sortie est terminée. Partagez vos photos et vos souvenirs !',
        }).select().single();
        if (!error && data) fil = fusionner(fil, messageDeGroupe(data));
      }

      if (!monte.current) return;
      setSortie(complete);
      // Un message en cours d'envoi reste affiché.
      setMessages(f => [...fil, ...f.filter(m => m.id.startsWith('temp-'))]);
      connaitre(fil.map(m => m.auteur));
      if (id) marquerGroupeLu(brute.id, id);
    } catch (e) {
      console.error('Erreur chargement de la conversation:', e);
    } finally {
      if (monte.current) setChargement(false);
    }
  }, [brute, connaitre]);

  useEffect(() => { charger(); }, [charger]);

  // Au retour dans l'app, on rattrape les messages reçus pendant qu'elle dormait.
  useEffect(() => {
    const s = AppState.addEventListener('change', e => { if (e === 'active') charger(); });
    return () => s.remove();
  }, [charger]);

  // En direct : chaque nouveau message s'ajoute, sans tout recharger.
  useEffect(() => {
    const canal = supabase.channel(`room-${brute.id}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages', filter: `sortie_id=eq.${brute.id}` }, ({ new: l }) => {
        if (!monte.current) return;
        const m = messageDeGroupe(l);
        setMessages(f => fusionner(f, m));
        connaitre([m.auteur]);
        if (moi) marquerGroupeLu(brute.id, moi);
      })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [brute.id, moi, connaitre]);

  const envoyer = async (contenu: string) => {
    if (!moi) return;
    const provisoire: MessageChat = { id: `temp-${Date.now()}`, auteur: moi, contenu, created_at: new Date().toISOString() };
    setMessages(f => [...f, provisoire]);
    try {
      const { data, error } = await avecDelai(Promise.resolve(
        supabase.from('messages').insert({ sortie_id: brute.id, user_id: moi, contenu }).select().single()), 15000);
      if (error) throw error;
      if (monte.current) setMessages(f => fusionner(f, messageDeGroupe(data)));
      marquerGroupeLu(brute.id, moi);
    } catch (e) {
      console.error('Erreur envoi:', e);
      if (!monte.current) return;
      setMessages(f => f.filter(m => m.id !== provisoire.id));
      Alert.alert('Message non envoyé', 'Vérifie ta connexion et réessaie.');
    }
  };

  const envoyerMedia = async (uri: string, type: TypeMedia) => {
    if (!moi) return;
    setEnvoiMedia(true);
    try {
      const { ext, mime } = formatMedia(uri, type);
      const media_url = await envoyerFichier(ESPACE_MEDIAS, `${brute.id}/${moi}_${Date.now()}.${ext}`, uri, mime);
      // Ce texte sert aux anciennes versions de l'app et aux notifications.
      const { data, error } = await supabase.from('messages')
        .insert({ sortie_id: brute.id, user_id: moi, contenu: type === 'image' ? '📷 Photo' : '🎥 Vidéo', media_url, media_type: type })
        .select().single();
      if (error) throw error;
      if (monte.current) setMessages(f => fusionner(f, messageDeGroupe(data)));
      marquerGroupeLu(brute.id, moi);
    } catch (e) {
      console.error('Erreur envoi du média:', e);
      Alert.alert('Envoi impossible', 'Vérifie ta connexion et réessaie.');
    } finally {
      if (monte.current) setEnvoiMedia(false);
    }
  };

  const supprimerMessage = (m: MessageChat) => {
    Alert.alert('Supprimer ce message ?', 'Le groupe verra « Message supprimé ».', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive', onPress: async () => {
          const { error } = await supabase.from('messages').update({ deleted: true }).eq('id', m.id);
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
    const envoyerSignalement = async (reason: string) => {
      const { error } = await supabase.from('reports').insert({ reporter_id: moi, message_id: m.id, sortie_id: brute.id, reported_user_id: m.auteur, reason });
      if (error) {
        console.error('Erreur signalement:', error);
        Alert.alert('Signalement impossible', 'Vérifie ta connexion et réessaie.');
        return;
      }
      Alert.alert('Merci', 'Notre équipe examinera ce message sous 24 h et prendra les mesures nécessaires.');
    };
    Alert.alert('Signaler ce message', 'Pour quelle raison ?', [
      ...['Contenu offensant', 'Harcèlement', 'Spam', 'Autre'].map(r => ({ text: r, onPress: () => { envoyerSignalement(r); } })),
      { text: 'Annuler', style: 'cancel' as const },
    ]);
  };

  const voirSortie = () => { Keyboard.dismiss(); setFiche(true); };
  const voirProfil = (id: string) => { Keyboard.dismiss(); setProfil(id); };

  const organise = !!moi && sortie.createur_id === moi;

  const passee = estPassee(sortie);
  const libelleQuitter = passee ? 'Quitter la conversation' : 'Je ne viens plus';

  const quitter = () => Alert.alert(passee ? 'Quitter la conversation ?' : 'Tu ne viens plus ?', passee ? 'Cette sortie disparaîtra aussi de ton profil.' : 'Ta place sera libérée et tu quitteras la conversation du groupe.', [
    { text: 'Annuler', style: 'cancel' },
    {
      text: libelleQuitter, style: 'destructive', onPress: async () => {
        try {
          await avecDelai(seRetirer(brute.id, moi!));
          onBack();
        } catch (e) {
          console.error('Erreur désinscription:', e);
          Alert.alert('Désinscription impossible', 'Vérifie ta connexion et réessaie.');
        }
      },
    },
  ]);

  const supprimerSortie = () => demanderSuppression(brute, 'Les inscrits ne la verront plus, et la conversation disparaîtra. C’est définitif.', onBack);

  const menu = () => Alert.alert(titreSortie(sortie), undefined, [
    { text: 'Voir la sortie', onPress: voirSortie },
    organise
      ? { text: 'Supprimer la sortie', style: 'destructive', onPress: supprimerSortie }
      : { text: libelleQuitter, style: 'destructive', onPress: quitter },
    { text: 'Annuler', style: 'cancel' },
  ]);

  const connus = useMemo(
    () => ({ ...Object.fromEntries(sortie.inscrits.map(x => [x.id, x])), ...personnes }),
    [sortie.inscrits, personnes],
  );

  const jour = titreJour(sortie.debut);
  const lieu = (rdvLieu || sortie.lieu_rencontre || sortie.lieu || '').split(', ')[0];

  const entete = (
    <>
      <EnteteChat
        titre={titreSortie(sortie)}
        detail={sortie.inscrits.map(x => (x.id === moi ? 'Toi' : x.prenom)).join(', ')}
        visages={<PileAvatars personnes={sortie.inscrits.filter(x => x.id !== moi)} taille={28} max={3} contour={c.fond} />}
        onRetour={onBack} onTitre={voirSortie} onMenu={menu}
      />
      <Pressable
        style={({ pressed }) => [styles.epingle, passee && styles.epinglePassee, pressed && { opacity: 0.85 }]} onPress={voirSortie}
        accessibilityRole="button" accessibilityLabel={`${jour}, ${heureCourte(sortie.debut)}, ${lieu}. Voir la sortie`}
      >
        <PhotoCadree mini photo={photoDeSortie(sortie)} sport={sortie.sport} largeur={76} hauteur={76} />
        <View style={styles.epingleTexte}>
          <Texte variante="sousTitre" couleur="surAccent" numberOfLines={1} style={{ fontSize: 19 }}>
            {passee ? `Sortie du ${sortie.debut.getDate()}/${String(sortie.debut.getMonth() + 1).padStart(2, '0')}` : `${jour}, ${heureCourte(sortie.debut)}`}
          </Texte>
          <Texte variante="detail" couleur="surAccentDoux" numberOfLines={1}>{[lieu, places(sortie)].filter(Boolean).join(', ')}</Texte>
        </View>
        <Icone nom="caret-right" taille={20} poids="gras" couleur={MARQUE.blanc} />
      </Pressable>
    </>
  );

  return (
    <View style={styles.cadre}>
      {!fiche && !profil && <BarreEtat surFondClair={!c.sombre} />}
      <SwipeBack onSwipeBack={onBack}>
        <Discussion
          groupe entete={entete} messages={messages} chargement={chargement} moi={moi} personnes={connus} envoiMedia={envoiMedia}
          invitation={'Personne n’a encore écrit.\nLance la conversation.'}
          onEnvoyer={envoyer} onMedia={envoyerMedia} onSupprimer={supprimerMessage} onSignaler={signaler} onProfil={voirProfil}
        />
      </SwipeBack>
      {fiche && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <RideDetailScreen sortie={sortie} onBack={() => { setFiche(false); charger(); }} />
        </View>
      )}
      {profil && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <PublicProfileScreen userId={profil} onBack={() => setProfil(null)} />
        </View>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  // Transparent : pendant le glissement de retour, on voit la page d'en dessous.
  cadre: { flex: 1 },
  page: { flex: 1, backgroundColor: c.fond },
  epingle: {
    marginHorizontal: 16, marginBottom: 8, height: 76, borderRadius: RAYONS.carte, overflow: 'hidden',
    backgroundColor: c.accent, flexDirection: 'row', alignItems: 'center', paddingRight: 16,
  },
  epinglePassee: { backgroundColor: MARQUE.ardoise },
  epingleTexte: { flex: 1, paddingLeft: 14, paddingRight: 8, gap: 3 },
}));
