import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Linking, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import type MapView from 'react-native-maps';
import * as Location from 'expo-location';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BarreEtat from '../components/BarreEtat';
import { usePlaceBarre } from '../components/BarreOnglets';
import Carte from '../components/Carte';
import CarteSortie, { HAUTEUR_CARTE } from '../components/CarteSortie';
import Epingle, { MaPosition } from '../components/Epingle';
import Bouton from '../components/ui/Bouton';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import { LYON, PERIODES, dansPeriode, periodeUtile, placer, zoneSerree, type Periode, type Point, type Zone } from '../lib/carte';
import { visiblePour } from '../lib/filtres';
import { LISTE_SPORTS, SPORTS, avecDelai, chargerSorties, titreSortie, type Sortie, type SortieAffichee } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, RAYONS, TOUCHE, creerStyles, useCouleurs } from '../theme';
import RideDetailScreen from './RideDetailScreen';

const ECART = 12;

/** Les sorties sur le plan. On fait glisser une affiche, l'épingle suit. On la touche, la sortie s'ouvre. */
export default function MapScreen() {
  const c = useCouleurs();
  const styles = useStyles();
  const navigation = useNavigation<any>();
  const { width: largeur } = useWindowDimensions();
  const haut = useSafeAreaInsets().top;
  const placeBarre = usePlaceBarre();
  const largeurCarte = largeur - MARGE * 2 - 48;
  const pas = largeurCarte + ECART;

  const plan = useRef<MapView>(null);
  const liste = useRef<FlatList<SortieAffichee>>(null);
  const zone = useRef<Zone>(LYON);

  const [sorties, setSorties] = useState<SortieAffichee[]>([]);
  const [statut, setStatut] = useState<'chargement' | 'pret' | 'erreur'>('chargement');
  const [moi, setMoi] = useState<string | null>(null);
  const [genre, setGenre] = useState('non_precise');
  /** Vide tant que la personne n'a rien choisi : on montre alors la première période où il y a des sorties. */
  const [choixPeriode, setChoixPeriode] = useState<Periode | null>(null);
  const [sport, setSport] = useState('all');
  const [choisie, setChoisie] = useState<string | null>(null);
  const [planPret, setPlanPret] = useState(false);
  const [position, setPosition] = useState<Point | null>(null);
  const [cherchePosition, setCherchePosition] = useState(false);
  const [ouverte, setOuverte] = useState<Sortie | null>(null);

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      const id = session?.user?.id;
      const [toutes, profil] = await avecDelai(Promise.all([
        chargerSorties(),
        id ? supabase.from('profiles').select('genre').eq('id', id).single() : null,
      ]));
      if (!monte.current) return;
      setMoi(id ?? null);
      if (profil?.data?.genre) setGenre(profil.data.genre);
      setSorties(toutes);
      setStatut('pret');
    } catch (e) {
      console.error('Erreur chargement de la carte:', e);
      if (monte.current) setStatut(s => (s === 'pret' ? s : 'erreur'));
    }
  }, []);

  /** Montre ma position si je l'ai déjà autorisée. Sans ça, on ne demande rien tant que je ne touche pas « Autour de moi ». */
  const voirPosition = useCallback(async () => {
    try {
      if (!(await Location.getForegroundPermissionsAsync()).granted) return;
      const p = await Location.getLastKnownPositionAsync();
      if (p && monte.current) setPosition({ latitude: p.coords.latitude, longitude: p.coords.longitude });
    } catch (e) {
      console.error('Erreur position:', e);
    }
  }, []);

  useFocusEffect(useCallback(() => { charger(); voirPosition(); }, [charger, voirPosition]));

  const situees = useMemo(() => sorties.filter(s => s.latitude && s.longitude && visiblePour(s, genre)), [sorties, genre]);
  const periode = choixPeriode ?? periodeUtile(situees);
  const visibles = useMemo(
    () => situees.filter(s => dansPeriode(s.debut, periode) && (sport === 'all' || s.sport === sport)),
    [situees, periode, sport],
  );
  const points = useMemo(() => placer(visibles), [visibles]);
  const suite = visibles.map(s => s.id).join();

  // Nouvelle liste : on cadre le plan sur toutes ses épingles, et on repart de la première affiche.
  useEffect(() => {
    if (!planPret || visibles.length === 0) return;
    liste.current?.scrollToOffset({ offset: 0, animated: false });
    setChoisie(visibles[0].id);
    const tous = [...points.values()];
    const serres = zoneSerree(tous);
    if (serres) {
      // Des départs tout proches (ou un seul) : on ne zoome pas jusqu'au trottoir.
      plan.current?.animateToRegion({ ...serres, latitude: serres.latitude - 0.008, latitudeDelta: 0.07, longitudeDelta: 0.07 }, 500);
    } else {
      plan.current?.fitToCoordinates(tous, { edgePadding: { top: haut + 160, right: 60, bottom: placeBarre + HAUTEUR_CARTE + 80, left: 60 }, animated: true });
    }
    // `suite` change seulement quand la liste des sorties change vraiment.
  }, [suite, planPret]);

  /** Choisit une sortie et amène son épingle dans la partie visible du plan. */
  const choisir = (s: SortieAffichee) => {
    if (s.id === choisie) return;
    setChoisie(s.id);
    const p = points.get(s.id);
    if (!p) return;
    const z = zone.current;
    const delta = Math.min(z.latitudeDelta, 0.2);
    plan.current?.animateToRegion({
      // Les affiches cachent le bas du plan : on vise un peu sous l'épingle.
      latitude: p.latitude - delta * 0.1, longitude: p.longitude,
      latitudeDelta: delta, longitudeDelta: Math.min(z.longitudeDelta, 0.2),
    }, 400);
  };

  const toucherEpingle = (s: SortieAffichee, i: number) => {
    choisir(s);
    liste.current?.scrollToOffset({ offset: i * pas, animated: true });
  };

  const autourDeMoi = async () => {
    if (cherchePosition) return;
    setCherchePosition(true);
    try {
      const droit = await Location.requestForegroundPermissionsAsync();
      if (!droit.granted) {
        Alert.alert('Où es-tu ?', 'Pour voir les sorties autour de toi, autorise la position dans les réglages de l’iPhone.', [
          { text: 'Plus tard', style: 'cancel' },
          { text: 'Ouvrir les réglages', onPress: () => { Linking.openSettings().catch(() => {}); } },
        ]);
        return;
      }
      const { coords } = await avecDelai(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 10000);
      if (!monte.current) return;
      const p = { latitude: coords.latitude, longitude: coords.longitude };
      setPosition(p);
      plan.current?.animateToRegion({ ...p, latitudeDelta: 0.08, longitudeDelta: 0.08 }, 600);
    } catch (e) {
      console.error('Erreur position:', e);
      Alert.alert('Position introuvable', 'Réessaie dans un instant, si possible à l’extérieur.');
    } finally {
      if (monte.current) setCherchePosition(false);
    }
  };

  const bulle = (titre: string, texte: string, bouton: React.ReactNode) => (
    <View style={styles.bulle}>
      <Texte variante="sousTitre">{titre}</Texte>
      <Texte variante="detail" couleur="texteDoux">{texte}</Texte>
      {bouton}
    </View>
  );

  const vide = () => {
    if (statut === 'chargement') return null;
    if (statut === 'erreur') {
      return bulle('Impossible de charger les sorties', 'Vérifie ta connexion, puis réessaie.',
        <Bouton compact titre="Réessayer" icone="arrow-clockwise" onPress={() => { setStatut('chargement'); charger(); }} />);
    }
    const ailleurs = situees.length > 0;
    return bulle(
      ailleurs ? 'Rien ici pour l’instant' : 'Aucune sortie pour l’instant',
      ailleurs ? 'Change de jour ou de sport, ou lance la sortie qui te manque.' : 'Choisis un jour et un lieu : les autres te rejoindront.',
      <View style={styles.boutons}>
        {ailleurs && <Bouton compact genre="discret" titre="Tout voir" onPress={() => { setChoixPeriode('toutes'); setSport('all'); }} />}
        <Bouton compact titre="Créer une sortie" onPress={() => navigation.navigate('Create')} style={{ flex: 1 }} />
      </View>,
    );
  };

  return (
    <View style={styles.page}>
      {!ouverte && <BarreEtat surFondClair={!c.sombre} />}
      <Carte
        ref={plan} style={StyleSheet.absoluteFill} initialRegion={LYON}
        onMapReady={() => setPlanPret(true)} onRegionChangeComplete={z => { zone.current = z; }}
      >
        {position && <MaPosition point={position} />}
        {visibles.map((s, i) => (
          <Epingle
            key={s.id} point={points.get(s.id)!} sport={s.sport} choisie={s.id === choisie} titre={titreSortie(s)}
            onPress={() => toucherEpingle(s, i)}
          />
        ))}
      </Carte>

      <View style={[styles.haut, { top: haut + 6 }]} pointerEvents="box-none">
        <View style={styles.periodes}>
          {PERIODES.map(p => {
            const actif = p.id === periode;
            return (
              <Pressable key={p.id} style={[styles.periode, actif && styles.actif]} onPress={() => setChoixPeriode(p.id)} accessibilityRole="button" accessibilityState={{ selected: actif }}>
                <Texte variante="detailFort" maxFontSizeMultiplier={1.1} style={{ color: actif ? c.surSelection : c.texte }}>{p.nom}</Texte>
              </Pressable>
            );
          })}
        </View>
        <View style={styles.sports}>
          {['all', ...LISTE_SPORTS].map(s => {
            const actif = s === sport;
            const infos = s === 'all' ? null : SPORTS[s as keyof typeof SPORTS];
            return (
              <Pressable key={s} style={[styles.sport, actif && styles.actif]} onPress={() => setSport(s)} accessibilityRole="button" accessibilityState={{ selected: actif }} accessibilityLabel={infos?.nom ?? 'Tous les sports'}>
                {infos
                  ? <Icone nom={infos.icone} taille={24} poids="gras" couleur={actif ? c.surSelection : c.texte} />
                  : <Texte variante="detailFort" maxFontSizeMultiplier={1.1} style={{ color: actif ? c.surSelection : c.texte }}>Tout</Texte>}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[styles.bas, { bottom: placeBarre }]} pointerEvents="box-none">
        <Pressable style={({ pressed }) => [styles.autour, pressed && { opacity: 0.8 }]} onPress={autourDeMoi} accessibilityRole="button" accessibilityLabel="Autour de moi">
          {cherchePosition ? <ActivityIndicator size="small" color={c.texte} /> : <Icone nom="navigation-arrow" taille={20} poids="plein" />}
          <Texte variante="detailFort" maxFontSizeMultiplier={1.1}>Autour de moi</Texte>
        </Pressable>
        {visibles.length === 0 ? vide() : (
          <FlatList
            ref={liste} horizontal data={visibles} keyExtractor={s => s.id} showsHorizontalScrollIndicator={false}
            snapToInterval={pas} decelerationRate="fast" contentContainerStyle={styles.cartes}
            getItemLayout={(_, i) => ({ length: pas, offset: i * pas, index: i })}
            onMomentumScrollEnd={e => {
              const s = visibles[Math.round(e.nativeEvent.contentOffset.x / pas)];
              if (s) choisir(s);
            }}
            renderItem={({ item }) => <CarteSortie sortie={item} moi={moi} largeur={largeurCarte} onOuvrir={() => setOuverte(item)} />}
          />
        )}
      </View>

      {ouverte && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <RideDetailScreen sortie={ouverte} onBack={() => { setOuverte(null); charger(); }} />
        </View>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  haut: { position: 'absolute', left: MARGE, right: MARGE, gap: 10 },
  periodes: { flexDirection: 'row', height: 50, borderRadius: 25, padding: 4, backgroundColor: c.barre, borderWidth: 1, borderColor: c.barreFilet },
  periode: { flex: 1, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  actif: { backgroundColor: c.selection, borderColor: c.selection },
  sports: { flexDirection: 'row', gap: 8 },
  sport: { flex: 1, height: TOUCHE + 2, borderRadius: 23, backgroundColor: c.barre, borderWidth: 1, borderColor: c.barreFilet, alignItems: 'center', justifyContent: 'center' },
  bas: { position: 'absolute', left: 0, right: 0, gap: 14 },
  autour: {
    alignSelf: 'flex-end', marginRight: MARGE, height: TOUCHE + 2, borderRadius: 23, paddingHorizontal: 18,
    flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: c.barre, borderWidth: 1, borderColor: c.barreFilet,
  },
  cartes: { paddingHorizontal: MARGE, gap: ECART },
  bulle: { marginHorizontal: MARGE, borderRadius: RAYONS.carte, padding: 18, gap: 8, backgroundColor: c.barre, borderWidth: 1, borderColor: c.barreFilet },
  boutons: { flexDirection: 'row', gap: 10, marginTop: 6 },
}));
