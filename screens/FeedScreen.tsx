import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Alert, Image, Pressable, RefreshControl, ScrollView, SectionList, StyleSheet, View,
  useWindowDimensions, type NativeScrollEvent, type NativeSyntheticEvent,
} from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AfficheSortie from '../components/AfficheSortie';
import BarreEtat from '../components/BarreEtat';
import { usePlaceBarre } from '../components/BarreOnglets';
import LigneSortie from '../components/LigneSortie';
import PhotoCadree from '../components/PhotoCadree';
import Bouton from '../components/ui/Bouton';
import BoutonRond from '../components/ui/BoutonRond';
import Puce from '../components/ui/Puce';
import Texte from '../components/ui/Texte';
import { correspond, defaultFilters, nombreFiltres, visiblePour, type Filters } from '../lib/filtres';
import { PHOTO_ACCUEIL, photoDeSortie } from '../lib/photos';
import { LISTE_SPORTS, SPORTS, avecDelai, chargerSorties, rejoindre, titreJour, type Sortie, type SortieAffichee } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, creerStyles, useAmbiance, useCouleurs } from '../theme';
import FiltersSheet from './FiltersSheet';
import NotificationsScreen from './NotificationsScreen';
import RideDetailScreen from './RideDetailScreen';

type Statut = 'chargement' | 'pret' | 'erreur';

export default function FeedScreen() {
  const c = useCouleurs();
  const styles = useStyles();
  const navigation = useNavigation<any>();
  const aOuvrir: Sortie | undefined = useRoute<any>().params?.ouvrir;
  const { changerAmbiance } = useAmbiance();
  const { width: largeur, height: hauteurEcran } = useWindowDimensions();
  const haut = useSafeAreaInsets().top;
  const placeBarre = usePlaceBarre();
  const hauteurPhoto = 196 + haut;

  const [sorties, setSorties] = useState<SortieAffichee[]>([]);
  const [statut, setStatut] = useState<Statut>('chargement');
  const [moi, setMoi] = useState<string | null>(null);
  const [genre, setGenre] = useState('non_precise');
  const [nonLues, setNonLues] = useState(0);
  const [sport, setSport] = useState('all');
  const [filtres, setFiltres] = useState<Filters>(defaultFilters);
  const [rafraichit, setRafraichit] = useState(false);
  const [inscription, setInscription] = useState<string | null>(null);
  const [defile, setDefile] = useState(false);
  const [photoAffichee, setPhotoAffichee] = useState(false);
  const [voirFiltres, setVoirFiltres] = useState(false);
  const [voirNotifs, setVoirNotifs] = useState(false);
  const [ouverte, setOuverte] = useState<Sortie | null>(null);

  // Une sortie vient d'être créée : on l'ouvre.
  useEffect(() => {
    if (!aOuvrir) return;
    setOuverte(aOuvrir);
    navigation.setParams({ ouvrir: undefined });
  }, [aOuvrir, navigation]);

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const liste = await avecDelai(chargerSorties());
      if (!monte.current) return;
      setSorties(liste);
      setStatut('pret');
    } catch (e) {
      console.error('Erreur chargerSorties:', e);
      // Une erreur passagère n'efface pas les sorties déjà affichées.
      if (monte.current) setStatut(s => (s === 'pret' ? s : 'erreur'));
    } finally {
      if (monte.current) setRafraichit(false);
    }
  }, []);

  const chargerProfil = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      const id = session?.user?.id;
      if (!id || !monte.current) return;
      setMoi(id);
      const [profil, notifs] = await avecDelai(Promise.all([
        supabase.from('profiles').select('genre').eq('id', id).single(),
        supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('user_id', id).eq('type', 'new_participant').eq('read', false),
      ]));
      if (!monte.current) return;
      if (profil.data?.genre) setGenre(profil.data.genre);
      setNonLues(notifs.count ?? 0);
    } catch (e) {
      console.error('Erreur chargerProfil:', e);
    }
  }, []);

  // À chaque retour sur la page : une sortie créée ou rejointe ailleurs apparaît aussitôt.
  useFocusEffect(useCallback(() => { charger(); chargerProfil(); }, [charger, chargerProfil]));

  const jeViens = async (s: SortieAffichee) => {
    if (!moi || inscription) return;
    setInscription(s.id);
    try {
      await avecDelai(rejoindre(s.id, moi));
      await charger();
    } catch (e) {
      console.error('Erreur rejoindre:', e);
      Alert.alert('Inscription impossible', 'Vérifie ta connexion et réessaie.');
    } finally {
      if (monte.current) setInscription(null);
    }
  };

  const visibles = useMemo(() => sorties.filter(s => visiblePour(s, genre)), [sorties, genre]);
  const filtrees = useMemo(
    () => visibles.filter(s => (sport === 'all' || s.sport === sport) && correspond(s, filtres)),
    [visibles, sport, filtres],
  );
  const affiche = filtrees[0] ?? null;

  const sections = useMemo(() => {
    const jours = new Map<string, SortieAffichee[]>();
    filtrees.slice(1).forEach(s => {
      const cle = s.debut.toDateString();
      jours.set(cle, [...(jours.get(cle) ?? []), s]);
    });
    return [...jours.entries()].map(([cle, data]) => ({
      cle, data, titre: titreJour(data[0].debut), suite: affiche?.debut.toDateString() === cle,
    }));
  }, [filtrees, affiche]);

  const effacerFiltres = () => { setSport('all'); setFiltres(defaultFilters); };

  const surDefilement = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const passe = e.nativeEvent.contentOffset.y > hauteurPhoto - haut;
    if (passe !== defile) setDefile(passe);
  };

  const aucune = statut === 'pret' && visibles.length === 0;
  const photo = affiche ? photoDeSortie(affiche) : aucune ? PHOTO_ACCUEIL : null;
  const hautClair = photo ? !!photo.hautClair && (photoAffichee || !c.sombre) : !c.sombre;
  const enFondClair = defile ? !c.sombre : hautClair;

  const actions = (
    <View style={[styles.actions, { top: haut + 6 }]} pointerEvents="box-none">
      {/* Pendant les essais : un appui long sur le logo change l'ambiance (nuit, nuit claire, jour). */}
      <Pressable onLongPress={__DEV__ ? changerAmbiance : undefined} accessible={false}>
        <Image source={require('../assets/logo_makker.png')} style={styles.logo} />
      </Pressable>
      <View style={styles.actionsDroite}>
        {!aucune && statut === 'pret' && (
          <BoutonRond icone="sliders-horizontal" libelle="Filtres" surPhoto={!!photo} pastille={nombreFiltres(filtres)} onPress={() => setVoirFiltres(true)} />
        )}
        <BoutonRond icone="bell" libelle="Notifications" surPhoto={!!photo} pastille={nonLues} onPress={() => setVoirNotifs(true)} />
      </View>
    </View>
  );

  const entete = (
    <View>
      {affiche ? (
        <AfficheSortie
          sortie={affiche} moi={moi} largeur={largeur} hauteurPhoto={hauteurPhoto} haut={haut}
          enCours={inscription === affiche.id} onOuvrir={() => setOuverte(affiche)} onRejoindre={() => jeViens(affiche)}
          onPhotoAffichee={setPhotoAffichee}
        />
      ) : aucune ? (
        <>
          <PhotoCadree photo={PHOTO_ACCUEIL} largeur={largeur} hauteur={Math.round(hauteurEcran * 0.46)} onAffichee={setPhotoAffichee} />
          <View style={styles.vide}>
            <Texte variante="affiche" couleur="surAccent">Aucune sortie{'\n'}pour l’instant</Texte>
            <Texte variante="corps" couleur="surAccentDoux" style={styles.videTexte}>
              Choisis un jour et un lieu : les autres te rejoindront.
            </Texte>
            <Bouton titre="Crée la première" genre="clair" icone="plus" onPress={() => navigation.navigate('Create')} />
          </View>
        </>
      ) : (
        <View style={{ height: haut + 64 }} />
      )}
      {actions}

      {statut === 'chargement' && <Squelette largeur={largeur} />}

      {statut === 'erreur' && (
        <View style={styles.message}>
          <Texte variante="titre">Impossible de charger les sorties</Texte>
          <Texte couleur="texteDoux">Vérifie ta connexion, puis réessaie.</Texte>
          <Bouton titre="Réessayer" icone="arrow-clockwise" onPress={() => { setStatut('chargement'); charger(); chargerProfil(); }} />
        </View>
      )}

      {statut === 'pret' && !aucune && (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.puces}>
          <Puce titre="Tout" active={sport === 'all'} onPress={() => setSport('all')} />
          {LISTE_SPORTS.map(s => (
            <Puce key={s} titre={SPORTS[s].nom} icone={SPORTS[s].icone} active={sport === s} onPress={() => setSport(s)} />
          ))}
        </ScrollView>
      )}

      {statut === 'pret' && !aucune && !affiche && (
        <View style={styles.message}>
          <Texte variante="titre">Rien avec ces filtres</Texte>
          <Texte couleur="texteDoux">Élargis ta recherche, ou lance la sortie qui te manque.</Texte>
          <Bouton titre="Voir toutes les sorties" onPress={effacerFiltres} />
          <Bouton titre="Créer une sortie" genre="discret" icone="plus" onPress={() => navigation.navigate('Create')} />
        </View>
      )}
    </View>
  );

  return (
    <View style={styles.page}>
      {!ouverte && <BarreEtat surFondClair={enFondClair || voirNotifs} />}
      <SectionList
        sections={sections}
        keyExtractor={s => s.id}
        ListHeaderComponent={entete}
        renderSectionHeader={({ section }) => (
          <View style={styles.jour}>
            <Texte variante="sousTitre" accessibilityRole="header">{section.titre}</Texte>
            <Texte variante="detail" couleur="texteDoux">
              {section.data.length}{section.suite ? (section.data.length > 1 ? ' autres' : ' autre') : ''} sortie{section.data.length > 1 ? 's' : ''}
            </Texte>
          </View>
        )}
        renderItem={({ item }) => <LigneSortie sortie={item} moi={moi} onOuvrir={() => setOuverte(item)} />}
        stickySectionHeadersEnabled={false}
        contentContainerStyle={{ paddingBottom: placeBarre }}
        onScroll={surDefilement}
        scrollEventThrottle={32}
        refreshControl={
          <RefreshControl
            refreshing={rafraichit} tintColor={c.accent} progressViewOffset={haut}
            onRefresh={() => { setRafraichit(true); charger(); chargerProfil(); }}
          />
        }
      />
      {defile && <View style={[styles.bandeHaut, { height: haut }]} pointerEvents="none" />}
      {/* Par-dessus la liste : en revenant, on la retrouve au même endroit. */}
      {ouverte && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <RideDetailScreen sortie={ouverte} onBack={() => { setOuverte(null); charger(); }} />
        </View>
      )}
      {voirNotifs && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <NotificationsScreen onBack={() => { setVoirNotifs(false); chargerProfil(); }} />
        </View>
      )}
      <FiltersSheet visible={voirFiltres} filters={filtres} onApply={setFiltres} onClose={() => setVoirFiltres(false)} />
    </View>
  );
}

/** Formes grises pendant le chargement. */
function Squelette({ largeur }: { largeur: number }) {
  const styles = useStyles();
  return (
    <View accessible accessibilityLabel="Chargement des sorties">
      <View style={[styles.bloc, { width: largeur, height: 260 }]} />
      {[0, 1, 2].map(i => (
        <View key={i} style={styles.squeletteLigne}>
          <View style={[styles.bloc, styles.squeletteVignette]} />
          <View style={{ flex: 1, gap: 12, justifyContent: 'center' }}>
            <View style={[styles.bloc, { height: 16, width: '70%', borderRadius: 8 }]} />
            <View style={[styles.bloc, { height: 14, width: '50%', borderRadius: 7 }]} />
          </View>
        </View>
      ))}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  actions: { position: 'absolute', left: MARGE, right: MARGE, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actionsDroite: { flexDirection: 'row', gap: 10 },
  logo: { width: 42, height: 42, borderRadius: 11 },
  bandeHaut: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: c.fond },
  puces: { paddingHorizontal: MARGE, paddingTop: 16, paddingBottom: 4, gap: 8 },
  jour: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', paddingHorizontal: MARGE, paddingTop: 18, paddingBottom: 6 },
  vide: { backgroundColor: c.accent, paddingHorizontal: MARGE, paddingTop: 20, paddingBottom: 24, gap: 12 },
  videTexte: { marginBottom: 6 },
  message: { paddingHorizontal: MARGE, paddingTop: 36, gap: 12 },
  bloc: { backgroundColor: c.surface },
  squeletteLigne: { flexDirection: 'row', gap: 14, paddingHorizontal: MARGE, paddingTop: 20 },
  squeletteVignette: { width: 86, height: 86, borderRadius: 14 },
}));
