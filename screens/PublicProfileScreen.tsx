import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BarreEtat from '../components/BarreEtat';
import { useBarreMasquee } from '../components/BarreOnglets';
import LigneSortie from '../components/LigneSortie';
import EnteteProfil, { HAUTEUR_PHOTO } from '../components/profil/EnteteProfil';
import SwipeBack from '../components/SwipeBack';
import Bouton from '../components/ui/Bouton';
import BoutonRond from '../components/ui/BoutonRond';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import { photoDeProfil } from '../lib/photos';
import { bloquer, chargerProfil, debloquer, estBloque, jourMois, moisAnnee, pratique, signalerProfil, type ProfilPublic } from '../lib/profils';
import { ajouterInscrits, avecDelai, estAVenir, infosSport, sortieFaite, sortiesDe, titreSortie, type Sortie, type SortieAffichee } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, RAYONS, creerStyles, useCouleurs } from '../theme';
import type { NomIcone } from '../theme/icones';
import DirectChatScreen from './DirectChatScreen';
import RideDetailScreen from './RideDetailScreen';

const RAISONS = ['Comportement inapproprié', 'Faux profil', 'Harcèlement', 'Autre'];

type Props = { userId: string; onBack: () => void };

/** Le profil de quelqu'un d'autre. Une seule question : est-ce que je peux partir avec cette personne ? */
export default function PublicProfileScreen({ userId, onBack }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const { top: haut, bottom: bas } = useSafeAreaInsets();
  useBarreMasquee();

  const [moi, setMoi] = useState<string | null>(null);
  const [profil, setProfil] = useState<ProfilPublic | null>(null);
  const [sorties, setSorties] = useState<SortieAffichee[]>([]);
  const [bloque, setBloque] = useState(false);
  const [erreur, setErreur] = useState(false);
  const [ecrire, setEcrire] = useState(false);
  const [ouverte, setOuverte] = useState<Sortie | null>(null);
  const [photoAffichee, setPhotoAffichee] = useState(false);
  const [defile, setDefile] = useState(false);

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      if (!session) throw new Error('Connexion indisponible');
      const id = session.user.id;
      const [p, siennes, b] = await avecDelai(Promise.all([
        chargerProfil(userId), sortiesDe(userId).then(ajouterInscrits), id === userId ? false : estBloque(userId, id),
      ]));
      if (!monte.current) return;
      setMoi(id);
      setProfil(p);
      setSorties(siennes);
      setBloque(b);
      setErreur(false);
    } catch (e) {
      console.error('Erreur chargement du profil:', e);
      if (monte.current) setErreur(true);
    }
  }, [userId]);

  useEffect(() => { charger(); }, [charger]);

  if (!profil) {
    return (
      <SwipeBack onSwipeBack={onBack}>
        <View style={styles.page}>
          <BarreEtat surFondClair={!c.sombre} />
          <View style={styles.attente}>
            {erreur ? (
              <>
                <Texte variante="titre">Impossible de charger ce profil</Texte>
                <Texte couleur="texteDoux">Vérifie ta connexion, puis réessaie.</Texte>
                <Bouton titre="Réessayer" icone="arrow-clockwise" onPress={() => { setErreur(false); charger(); }} />
              </>
            ) : <ActivityIndicator color={c.texteDoux} />}
          </View>
          <View style={[styles.actions, { top: haut + 6 }]}><BoutonRond icone="arrow-left" libelle="Retour" onPress={onBack} /></View>
        </View>
      </SwipeBack>
    );
  }

  const cestMoi = moi === userId;
  const prenom = profil.prenom;
  const passees = sorties.filter(s => sortieFaite(s, userId)).sort((a, b) => b.debut.getTime() - a.debut.getTime());
  const aVenir = sorties.filter(estAVenir).sort((a, b) => a.debut.getTime() - b.debut.getTime());
  const ensemble = cestMoi ? [] : passees.filter(s => s.inscrits.some(x => x.id === moi));
  const photo = photoDeProfil(profil);

  const reessayer = (titre: string) => (e: unknown) => {
    console.error(titre, e);
    Alert.alert(titre, 'Vérifie ta connexion et réessaie.');
  };

  const signaler = () => Alert.alert(`Signaler ${prenom}`, 'Pour quelle raison ?', [
    ...RAISONS.map(r => ({
      text: r, onPress: () => {
        signalerProfil(userId, moi!, r)
          .then(() => Alert.alert('Merci', 'Notre équipe examinera ce profil sous 24 h et prendra les mesures nécessaires.'))
          .catch(reessayer('Signalement impossible'));
      },
    })),
    { text: 'Annuler', style: 'cancel' as const },
  ]);

  const demanderBlocage = () => Alert.alert(`Bloquer ${prenom} ?`, 'Tu ne verras plus ses sorties, et vous ne pourrez plus vous écrire en privé.', [
    { text: 'Annuler', style: 'cancel' },
    {
      text: 'Bloquer', style: 'destructive', onPress: () => {
        bloquer(userId, moi!).then(() => { if (monte.current) setBloque(true); }).catch(reessayer('Blocage impossible'));
      },
    },
  ]);

  const lever = () => {
    debloquer(userId, moi!).then(() => { if (monte.current) setBloque(false); }).catch(reessayer('Déblocage impossible'));
  };

  const menu = () => Alert.alert(prenom, undefined, [
    { text: 'Signaler', onPress: signaler },
    bloque ? { text: 'Débloquer', onPress: lever } : { text: 'Bloquer', style: 'destructive', onPress: demanderBlocage },
    { text: 'Annuler', style: 'cancel' },
  ]);

  const info = (icone: NomIcone, titre: string, detail?: string | null) => (
    <View key={titre} style={styles.info} accessible>
      <View style={styles.infoIcone}><Icone nom={icone} taille={25} /></View>
      <View style={styles.infoTexte}>
        <Texte variante="nom">{titre}</Texte>
        {detail && <Texte variante="detail" couleur="texteDoux">{detail}</Texte>}
      </View>
    </View>
  );

  return (
    <View style={styles.cadre}>
      {!ecrire && !ouverte && <BarreEtat surFondClair={defile ? !c.sombre : !!photo.hautClair && (photoAffichee || !c.sombre)} />}
      <SwipeBack onSwipeBack={onBack}>
        <View style={styles.page}>
          <ScrollView
            contentContainerStyle={{ paddingBottom: (cestMoi ? 24 : 110) + bas }} bounces={false} scrollEventThrottle={32}
            onScroll={e => {
              const passe = e.nativeEvent.contentOffset.y > HAUTEUR_PHOTO - 52;
              if (passe !== defile) setDefile(passe);
            }}
          >
            <EnteteProfil profil={profil} onPhotoAffichee={setPhotoAffichee} />

            <View style={styles.infos}>
              {pratique(profil, passees).map(x => info(infosSport(x.sport).icone, x.titre, x.detail))}
              {ensemble.length > 0 && info(
                'handshake', ensemble.length > 1 ? `${ensemble.length} sorties ensemble` : 'Une sortie ensemble',
                `${ensemble.length > 1 ? 'La dernière : ' : ''}${titreSortie(ensemble[0])}, le ${jourMois(ensemble[0].debut)}`,
              )}
              {info(
                'calendar-check', passees.length === 0 ? 'Nouveau profil' : `${passees.length} sortie${passees.length > 1 ? 's' : ''} avec Makker`,
                profil.created_at ? `Membre depuis ${moisAnnee(profil.created_at)}` : null,
              )}
            </View>

            {aVenir.length > 0 && !bloque && (
              <>
                <Texte variante="sousTitre" accessibilityRole="header" style={styles.titre}>{cestMoi ? 'Mes prochaines sorties' : 'Ses prochaines sorties'}</Texte>
                {aVenir.slice(0, 5).map(s => <LigneSortie key={s.id} avecJour sortie={s} moi={moi} onOuvrir={() => setOuverte(s)} />)}
              </>
            )}

            <View style={[styles.actions, { top: haut + 6 }]} pointerEvents="box-none">
              <BoutonRond icone="arrow-left" libelle="Retour" surPhoto onPress={onBack} />
              {!cestMoi && <BoutonRond icone="dots-three" libelle="Plus d’options" surPhoto onPress={menu} />}
            </View>
          </ScrollView>

          {defile && (
            <View style={[styles.barreHaut, { paddingTop: haut }]}>
              <Pressable style={styles.barreBouton} onPress={onBack} accessibilityRole="button" accessibilityLabel="Retour">
                <Icone nom="arrow-left" taille={24} poids="gras" />
              </Pressable>
              <Texte variante="nom" numberOfLines={1} style={styles.barreTitre}>{prenom}</Texte>
              {cestMoi ? <View style={styles.barreBouton} /> : (
                <Pressable style={styles.barreBouton} onPress={menu} accessibilityRole="button" accessibilityLabel="Plus d’options">
                  <Icone nom="dots-three" taille={26} poids="gras" />
                </Pressable>
              )}
            </View>
          )}

          {!cestMoi && (
            <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
              {bloque
                ? <Bouton titre={`Débloquer ${prenom}`} genre="discret" onPress={lever} />
                : <Bouton titre="Envoyer un message" icone="chat-circle" onPress={() => setEcrire(true)} />}
            </View>
          )}
        </View>
      </SwipeBack>

      {ouverte && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <RideDetailScreen sortie={ouverte} onBack={() => { setOuverte(null); charger(); }} />
        </View>
      )}
      {ecrire && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <DirectChatScreen partner={profil} depuisProfil onBack={() => setEcrire(false)} />
        </View>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  // Transparent : pendant le glissement de retour, on voit la page d'en dessous.
  cadre: { flex: 1 },
  page: { flex: 1, backgroundColor: c.fond },
  attente: { flex: 1, justifyContent: 'center', paddingHorizontal: MARGE, gap: 12 },
  actions: { position: 'absolute', left: MARGE, right: MARGE, flexDirection: 'row', justifyContent: 'space-between' },
  infos: { paddingHorizontal: MARGE, paddingTop: 26, gap: 18 },
  info: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  infoIcone: { width: 50, height: 50, borderRadius: RAYONS.vignette, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  infoTexte: { flex: 1, gap: 2 },
  titre: { paddingHorizontal: MARGE, marginTop: 32, marginBottom: 6 },
  barreHaut: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, backgroundColor: c.fond, borderBottomWidth: 1, borderBottomColor: c.filet },
  barreBouton: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  barreTitre: { flex: 1, textAlign: 'center' },
  pied: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.fond, borderTopWidth: 1, borderTopColor: c.filet, paddingHorizontal: MARGE, paddingTop: 12 },
}));
