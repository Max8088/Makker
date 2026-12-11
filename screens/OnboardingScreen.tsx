import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Switch, View, useWindowDimensions } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatars';
import ChoixSports from '../components/ChoixSports';
import LigneSortie from '../components/LigneSortie';
import { PhotoEntete } from '../components/PhotoCadree';
import Bouton from '../components/ui/Bouton';
import Champ from '../components/ui/Champ';
import FormulaireDefilant from '../components/ui/FormulaireDefilant';
import Icone from '../components/ui/Icone';
import Puce from '../components/ui/Puce';
import Texte from '../components/ui/Texte';
import { visiblePour } from '../lib/filtres';
import { enregistrerTelephone, noterProposition } from '../lib/notifications';
import { PHOTO_ACCUEIL, photoDeSport } from '../lib/photos';
import { CRENEAUX, GENRES, changerAvatar, ecrireSports, lireCreneaux, texteSorties, type SportPratique } from '../lib/profils';
import { avecDelai, chargerSorties, etatSortie, type Sortie, type SortieAffichee } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, MARQUE, RAYONS, creerStyles, useCouleurs } from '../theme';
import type { NomIcone } from '../theme/icones';

/** Ce que la personne veut faire en arrivant dans l'app. */
export type Arrivee = { creer?: boolean; ouvrir?: Sortie };

const ICONES_CRENEAUX: Record<string, NomIcone> = { matin: 'sun-horizon', aprem: 'sun', soir: 'moon', weekend: 'calendar-blank' };

/** Inscription : le sport, la personne, ses créneaux. Puis de vraies sorties, tout de suite. */
export default function OnboardingScreen({ onFinish }: { onFinish: (arrivee?: Arrivee) => void }) {
  const c = useCouleurs();
  const styles = useStyles();
  const { width: largeur } = useWindowDimensions();
  const { top: haut, bottom: bas } = useSafeAreaInsets();

  const [etape, setEtape] = useState<1 | 2 | 3 | 'fin'>(1);
  const [moi, setMoi] = useState<string | null>(null);
  const [sports, setSports] = useState<SportPratique[]>([]);
  const [prenom, setPrenom] = useState('');
  const [ville, setVille] = useState('Lyon');
  const [photo, setPhoto] = useState<string | null>(null);
  const [genre, setGenre] = useState('non_precise');
  const [creneaux, setCreneaux] = useState<string[]>([]);
  const [prevenir, setPrevenir] = useState(true);
  const [envoiPhoto, setEnvoiPhoto] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [sorties, setSorties] = useState<SortieAffichee[] | null>(null);
  const [photoAffichee, setPhotoAffichee] = useState(false);

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  // Ce qu'on sait déjà : le prénom et la photo arrivent avec Apple ou Google.
  useEffect(() => {
    const preparer = async (essai = 1): Promise<void> => {
      try {
        const { data: { session } } = await avecDelai(supabase.auth.getSession());
        const user = session?.user;
        if (!user || !monte.current) return;
        setMoi(user.id);
        const { data: p } = await avecDelai(Promise.resolve(supabase.from('profiles').select('*').eq('id', user.id).maybeSingle()));
        if (!monte.current) return;
        // Juste après une première connexion, le profil peut mettre un instant à apparaître.
        if (!p && essai < 3) { setTimeout(() => { if (monte.current) preparer(essai + 1); }, 1200); return; }
        const infos = user.user_metadata ?? {};
        setPrenom(x => x || p?.prenom || String(infos.full_name ?? infos.name ?? '').split(' ')[0]);
        setPhoto(x => x ?? p?.avatar_url ?? infos.avatar_url ?? null);
        if (p?.ville) setVille(p.ville);
        if (p?.genre) setGenre(p.genre);
        if (p?.creneaux) setCreneaux(lireCreneaux(p.creneaux));
      } catch (e) {
        console.error('Erreur préparation de l’inscription:', e);
      }
    };
    preparer();
  }, []);

  useEffect(() => {
    if (etape !== 3) return;
    avecDelai(chargerSorties()).then(l => { if (monte.current) setSorties(l); }).catch(e => {
      console.error('Erreur chargement des sorties:', e);
      if (monte.current) setSorties([]);
    });
  }, [etape]);

  const choisirPhoto = async () => {
    if (!moi) return;
    setEnvoiPhoto(true);
    try {
      const adresse = await changerAvatar(moi);
      if (adresse && monte.current) setPhoto(adresse);
    } catch (e) {
      console.error('Erreur photo:', e);
      Alert.alert('Photo non enregistrée', 'Vérifie ta connexion et réessaie.');
    } finally {
      if (monte.current) setEnvoiPhoto(false);
    }
  };

  const terminer = async (avecNotifications: boolean) => {
    if (!moi) { Alert.alert('Connexion indisponible', 'Vérifie ta connexion et réessaie.'); return; }
    setEnCours(true);
    try {
      const { error } = await avecDelai(Promise.resolve(supabase.from('profiles').upsert({
        id: moi, prenom: prenom.trim(), ville: ville.trim(), genre, creneaux: JSON.stringify(creneaux), alertes_sorties: avecNotifications,
        onboarding_completed: true, ...(sports.length > 0 ? ecrireSports(sports) : {}), ...(photo ? { avatar_url: photo } : {}),
      }, { onConflict: 'id' })), 12000);
      if (error) throw error;
      noterProposition();
      if (avecNotifications) await enregistrerTelephone(moi, true);
      if (monte.current) setEtape('fin');
    } catch (e) {
      console.error('Erreur fin d’inscription:', e);
      Alert.alert('Profil non enregistré', 'Vérifie ta connexion et réessaie.');
    } finally {
      if (monte.current) setEnCours(false);
    }
  };

  const suivant = () => {
    if (etape === 1) setEtape(2);
    else if (etape === 2) {
      if (prenom.trim()) setEtape(3);
      else Alert.alert('Ton prénom', 'C’est le nom que les autres voient : il nous le faut.');
    } else terminer(prevenir);
  };
  const passer = () => (etape === 3 ? terminer(false) : etape === 1 ? setEtape(2) : suivant());

  if (etape === 'fin') {
    const choisis = sports.map(s => s.sport);
    // Seulement celles qu'on peut vraiment rejoindre : de son sport, et où il reste de la place.
    const pourMoi = (sorties ?? []).filter(s => visiblePour(s, genre) && etatSortie(s, moi) === 'ouverte'
      && (choisis.length === 0 || choisis.includes(s.sport as SportPratique['sport'])));
    const image = choisis[0] ? photoDeSport(choisis[0]) : PHOTO_ACCUEIL;
    return (
      <View style={styles.page}>
        <StatusBar style={photoAffichee && image.hautClair ? 'dark' : 'light'} />
        <ScrollView contentContainerStyle={{ paddingBottom: 150 + bas }} bounces={false}>
          <PhotoEntete photo={image} largeur={largeur} hauteur={196 + haut} haut={haut} onAffichee={setPhotoAffichee} />
          <View style={styles.bandeau}>
            <Texte variante="affiche" couleur="surAccent" accessibilityRole="header">C’est parti,{'\n'}{prenom.trim()}</Texte>
            <Texte couleur="surAccentDoux">{sorties ? texteSorties(pourMoi, choisis) : 'On cherche tes sorties…'}</Texte>
          </View>
          <View style={{ paddingTop: 10 }}>
            {pourMoi.slice(0, 3).map(s => <LigneSortie key={s.id} avecJour sortie={s} moi={moi} onOuvrir={() => onFinish({ ouvrir: s })} />)}
          </View>
        </ScrollView>
        <View style={[styles.piedFixe, { paddingBottom: Math.max(bas, 16) }]}>
          {sorties && pourMoi.length === 0 ? (
            <>
              <Bouton titre="Crée la première" icone="plus" onPress={() => onFinish({ creer: true })} />
              <Bouton titre="Plus tard" genre="discret" onPress={() => onFinish()} />
            </>
          ) : <Bouton titre="Voir les sorties" enCours={!sorties} onPress={() => onFinish()} />}
        </View>
      </View>
    );
  }

  return (
    <>
      <StatusBar style={c.sombre ? 'light' : 'dark'} />
      <FormulaireDefilant
        page={etape}
        entete={(
          <View style={[styles.entete, { paddingTop: haut + 2 }]}>
            <Pressable
              style={styles.retour} disabled={etape === 1} onPress={() => setEtape(etape === 3 ? 2 : 1)}
              accessibilityRole="button" accessibilityLabel="Retour" accessibilityElementsHidden={etape === 1}
            >
              {etape > 1 && <Icone nom="arrow-left" taille={25} poids="gras" />}
            </Pressable>
            <View style={styles.barres} accessible accessibilityLabel={`Étape ${etape} sur 3`}>
              {[1, 2, 3].map(n => <View key={n} style={[styles.barre, n <= etape && styles.barrePleine]} />)}
            </View>
            <Pressable style={styles.passer} onPress={passer} disabled={enCours} accessibilityRole="button">
              <Texte variante="detailFort" couleur="texteDoux">Passer</Texte>
            </Pressable>
          </View>
        )}
        pied={(
          <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
            <Bouton titre={etape === 3 ? 'Terminer' : 'Continuer'} desactive={etape === 1 && sports.length === 0} enCours={enCours} onPress={suivant} />
          </View>
        )}
      >
        {etape === 1 && (
          <>
            <View style={styles.titre}>
              <Texte variante="ecran" accessibilityRole="header">Tu fais quoi ?</Texte>
              <Texte couleur="texteDoux">Choisis un ou plusieurs sports.</Texte>
            </View>
            <ChoixSports sports={sports} onChange={setSports} />
          </>
        )}

        {etape === 2 && (
          <>
            <Texte variante="ecran" accessibilityRole="header">Et toi ?</Texte>
            <Pressable style={styles.photo} onPress={choisirPhoto} disabled={envoiPhoto} accessibilityRole="button" accessibilityLabel={photo ? 'Changer ma photo' : 'Ajouter ma photo'}>
              <View>
                <Avatar personne={{ id: moi ?? '', prenom, avatar_url: photo }} taille={104} />
                <View style={styles.camera}>{envoiPhoto ? <ActivityIndicator size="small" color={MARQUE.blanc} /> : <Icone nom="camera" taille={20} poids="gras" couleur={MARQUE.blanc} />}</View>
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Texte variante="corpsFort">Ta photo</Texte>
                <Texte variante="detail" couleur="texteDoux">On rejoint plus facilement quelqu’un dont on voit le visage.</Texte>
              </View>
            </Pressable>
            <View style={styles.bloc}>
              <Texte variante="corpsFort">Prénom</Texte>
              <Champ value={prenom} onChangeText={setPrenom} autoComplete="given-name" textContentType="givenName" maxLength={30} returnKeyType="done" />
            </View>
            <View style={styles.bloc}>
              <Texte variante="corpsFort">Ville</Texte>
              <Champ icone="map-pin" value={ville} onChangeText={setVille} maxLength={40} returnKeyType="done" />
            </View>
            <View style={styles.bloc}>
              <Texte variante="corpsFort">Genre</Texte>
              <Texte variante="detail" couleur="texteDoux">Sert aux sorties réservées aux femmes ou aux hommes.</Texte>
              <View style={styles.puces}>
                {Object.entries(GENRES).map(([id, nom]) => <Puce key={id} titre={nom} active={genre === id} onPress={() => setGenre(id)} />)}
              </View>
            </View>
          </>
        )}

        {etape === 3 && (
          <>
            <View style={styles.titre}>
              <Texte variante="ecran" accessibilityRole="header">Quand sors-tu ?</Texte>
              <Texte couleur="texteDoux">Choisis tout ce qui te va.</Texte>
            </View>
            <View style={styles.grille}>
              {Object.entries(CRENEAUX).map(([id, nom]) => {
                const actif = creneaux.includes(id);
                return (
                  <Pressable
                    key={id} style={[styles.creneau, actif && styles.creneauActif]} accessibilityRole="checkbox" accessibilityState={{ checked: actif }}
                    onPress={() => setCreneaux(l => (actif ? l.filter(x => x !== id) : Object.keys(CRENEAUX).filter(x => x === id || l.includes(x))))}
                  >
                    <Icone nom={ICONES_CRENEAUX[id]} taille={23} poids="gras" couleur={actif ? MARQUE.blanc : c.texte} />
                    <Texte variante="corpsFort" maxFontSizeMultiplier={1.1} numberOfLines={1} style={{ fontSize: 16, color: actif ? MARQUE.blanc : c.texte }}>{nom}</Texte>
                  </Pressable>
                );
              })}
            </View>
            <View style={styles.carte}>
              <View style={styles.carteTitre}>
                <Texte variante="sousTitre">On te prévient ?</Texte>
                <Switch value={prevenir} onValueChange={setPrevenir} trackColor={{ true: c.accent, false: c.filet }} thumbColor={MARQUE.blanc} ios_backgroundColor={c.filet} accessibilityLabel="Recevoir les notifications" />
              </View>
              {([['bell', 'Une nouvelle sortie qui te correspond', 'Ton sport, ton niveau, tes créneaux'], ['users-three', 'Quelqu’un rejoint ta sortie', null], ['chat-circle', 'Tu reçois un message', null]] as const).map(([icone, texte, detail]) => (
                <View key={icone} style={styles.raison}>
                  <Icone nom={icone} taille={23} />
                  <View style={{ flex: 1 }}>
                    <Texte>{texte}</Texte>
                    {detail && <Texte variante="petit" couleur="texteDoux">{detail}</Texte>}
                  </View>
                </View>
              ))}
              <Texte variante="detail" couleur="texteDoux">Rien d’autre, promis.</Texte>
            </View>
          </>
        )}
      </FormulaireDefilant>
    </>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  entete: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: MARGE, gap: 6, backgroundColor: c.fond },
  retour: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  barres: { flex: 1, flexDirection: 'row', gap: 7 },
  barre: { flex: 1, height: 5, borderRadius: 3, backgroundColor: c.filet },
  barrePleine: { backgroundColor: c.selection },
  passer: { height: 48, paddingLeft: 14, justifyContent: 'center' },
  titre: { gap: 6 },
  bloc: { gap: 10 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  camera: { position: 'absolute', right: -3, bottom: -3, width: 42, height: 42, borderRadius: 21, borderWidth: 4, borderColor: c.fond, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  creneau: { flexBasis: '47%', flexGrow: 1, height: 62, borderRadius: RAYONS.bouton + 2, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', gap: 11, paddingHorizontal: 16 },
  creneauActif: { backgroundColor: c.accent },
  carte: { borderRadius: RAYONS.carte, backgroundColor: c.surface, padding: 18, gap: 14 },
  carteTitre: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  raison: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  pied: { paddingHorizontal: MARGE, paddingTop: 12, backgroundColor: c.fond },
  bandeau: { backgroundColor: c.accent, paddingHorizontal: MARGE, paddingTop: 18, paddingBottom: 22, gap: 10 },
  piedFixe: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.fond, borderTopWidth: 1, borderTopColor: c.filet, paddingHorizontal: MARGE, paddingTop: 12, gap: 10 },
}));
