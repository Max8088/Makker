import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Circle, Marker } from 'react-native-maps';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatars';
import BarreEtat from '../components/BarreEtat';
import Carte from '../components/Carte';
import { useBarreMasquee } from '../components/BarreOnglets';
import { PhotoEntete } from '../components/PhotoCadree';
import SwipeBack from '../components/SwipeBack';
import Bouton from '../components/ui/Bouton';
import BoutonRond from '../components/ui/BoutonRond';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import { invitation } from '../lib/partage';
import { photoDeSortie } from '../lib/photos';
import {
  NIVEAUX, ajouterInscrits, avecDelai, chiffres, dateComplete, debutSortie, estAVenir, etatSortie, infosSport, places,
  rejoindre, seRetirer, titreSortie, type Sortie, type SortieAffichee,
} from '../lib/sorties';
import { RAYON_RDV, chargerRdv, type Rdv } from '../lib/rdv';
import { demanderSuppression, nomRythme, rythmeDe, type Rythme } from '../lib/series';
import { supabase } from '../lib/supabase';
import { MARGE, MARQUE, RAYONS, creerStyles, useCouleurs } from '../theme';
import EditRideScreen from './EditRideScreen';
import PublicProfileScreen from './PublicProfileScreen';

const OUVERT_A: Record<string, string> = { femmes: 'Réservée aux femmes', hommes: 'Réservée aux hommes' };

type Props = { sortie: Sortie; onBack: () => void };

export default function RideDetailScreen({ sortie: brute, onBack }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const { width: largeur } = useWindowDimensions();
  const { top: haut, bottom: bas } = useSafeAreaInsets();
  useBarreMasquee();

  const [sortie, setSortie] = useState<SortieAffichee>(() => ({ inscrits: [], ...brute, debut: debutSortie(brute) }));
  const [moi, setMoi] = useState<string | null>(null);
  const [prete, setPrete] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const [profil, setProfil] = useState<string | null>(null);
  const [modifier, setModifier] = useState(false);
  const [defile, setDefile] = useState(false);
  const [rythme, setRythme] = useState<Rythme | null>(null);
  /** L'adresse exacte, pour les inscrits et l'organisateur. */
  const [rdv, setRdv] = useState<Rdv | null>(null);
  // Le point exact pour les inscrits ; pour les autres, la commune et un cercle d'environ 500 m.
  const exact = rdv?.latitude && rdv?.longitude ? { ...rdv, latitude: rdv.latitude, longitude: rdv.longitude } : null;

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      const [[complete], r, point] = await avecDelai(Promise.all([
        ajouterInscrits([brute]), rythmeDe(brute.serie_id).catch(() => null), chargerRdv(brute.id).catch(() => null),
      ]));
      if (!monte.current) return;
      setMoi(session?.user?.id ?? null);
      setSortie(complete);
      setRythme(r);
      setRdv(point);
    } catch (e) {
      console.error('Erreur chargement de la sortie:', e);
    } finally {
      if (monte.current) setPrete(true);
    }
  }, [brute]);

  useEffect(() => { charger(); }, [charger]);

  const agir = async (action: () => Promise<void>, titreErreur: string) => {
    setEnCours(true);
    try {
      await avecDelai(action());
      await charger();
    } catch (e) {
      console.error(titreErreur, e);
      Alert.alert(titreErreur, 'Vérifie ta connexion et réessaie.');
    } finally {
      if (monte.current) setEnCours(false);
    }
  };

  const jeViens = () => {
    if (!moi) { Alert.alert('Inscription impossible', 'Vérifie ta connexion et réessaie.'); charger(); return; }
    agir(() => rejoindre(sortie.id, moi), 'Inscription impossible');
  };

  const jeNeViensPlus = () => {
    if (!moi) return;
    Alert.alert('Tu ne viens plus ?', 'Ta place sera libérée et tu quitteras la conversation du groupe.', [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Je ne viens plus', style: 'destructive', onPress: () => agir(() => seRetirer(sortie.id, moi), 'Désinscription impossible') },
    ]);
  };

  const supprimer = () => demanderSuppression(sortie, 'Les inscrits ne la verront plus. C’est définitif.', onBack);

  const partager = async () => {
    try {
      await Share.share({ message: invitation(sortie) });
    } catch (e) {
      console.error('Erreur partage:', e);
    }
  };

  const ouvrirPlans = () => {
    if (!exact) return;
    const point = `${exact.latitude},${exact.longitude}`;
    const nom = encodeURIComponent(lieu);
    Linking.openURL(Platform.OS === 'ios' ? `maps://?q=${nom}&ll=${point}` : `geo:${point}?q=${point}(${nom})`).catch(() => {});
  };

  if (modifier) {
    return <EditRideScreen sortie={sortie} onBack={() => setModifier(false)} onSaved={() => { setModifier(false); onBack(); }} />;
  }
  if (profil) return <PublicProfileScreen userId={profil} onBack={() => setProfil(null)} />;

  const etat = etatSortie(sortie, moi);
  const passee = !estAVenir(sortie);
  const sport = infosSport(sortie.sport);
  const niveau = NIVEAUX[sortie.niveau]?.nom.toLowerCase();
  const photo = photoDeSortie(sortie);
  const lieu = exact?.lieu || sortie.lieu_rencontre || sortie.lieu || 'Point de départ';
  const situee = !!exact || (!!sortie.latitude && !!sortie.longitude);
  const hauteurPhoto = 244 + haut;
  const libres = sortie.participants_max ? Math.max(0, sortie.participants_max - sortie.inscrits.length) : 0;

  const corbeille = (
    <Pressable style={styles.corbeille} onPress={supprimer} accessibilityRole="button" accessibilityLabel="Supprimer la sortie">
      <Icone nom="trash" taille={24} />
    </Pressable>
  );

  return (
    <SwipeBack onSwipeBack={onBack}>
      <View style={styles.page}>
        <BarreEtat surFondClair={!c.sombre} />
        <ScrollView
          contentContainerStyle={{ paddingBottom: 128 + bas }} bounces={false} scrollEventThrottle={32}
          onScroll={e => {
            const passe = e.nativeEvent.contentOffset.y > hauteurPhoto - haut - 52;
            if (passe !== defile) setDefile(passe);
          }}
        >
          <PhotoEntete photo={photo} sport={sortie.sport} largeur={largeur} hauteur={hauteurPhoto} haut={haut} />

          <View style={styles.bandeau}>
            <View style={styles.sport}>
              <Icone nom={sport.icone} taille={21} poids="gras" couleur={MARQUE.blanc} />
              <Texte variante="detailFort" couleur="surAccentDoux">{sport.nomLong}{niveau ? `, niveau ${niveau}` : ''}</Texte>
            </View>
            <Texte variante="affiche" couleur="surAccent" accessibilityRole="header">{titreSortie(sortie)}</Texte>
            <Texte variante="corpsFort" couleur="surAccent">{dateComplete(sortie.debut)}</Texte>
            {rythme && (
              <View style={styles.sport}>
                <Icone nom="repeat" taille={19} poids="gras" couleur={MARQUE.blanc} />
                <Texte variante="detailFort" couleur="surAccentDoux">{nomRythme(rythme)}</Texte>
              </View>
            )}
          </View>

          <View style={styles.corps}>
            <View style={styles.chiffres}>
              {chiffres(sortie).map((x, i) => (
                <View key={x.nom} style={[styles.chiffre, i > 0 && styles.chiffreSuivant, x.unite === 'm' && { flex: 1.3 }]}>
                  <Texte variante="chiffre" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{x.valeur}</Texte>
                  <Texte variante="detail" couleur="texteDoux">{x.nom}</Texte>
                </View>
              ))}
            </View>

            <View style={styles.titreRang}>
              <Texte variante="sousTitre" accessibilityRole="header">{passee ? 'Ils y étaient' : 'Ils y vont'}</Texte>
              {prete && <Texte variante="detail" couleur="texteDoux">{places(sortie)}</Texte>}
            </View>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.gens}>
            {sortie.inscrits.map(p => (
              <Pressable
                key={p.id} style={styles.personne} onPress={() => setProfil(p.id)}
                accessibilityRole="button" accessibilityLabel={p.id === sortie.createur_id ? `${p.prenom}, organise la sortie` : p.prenom}
              >
                <Avatar personne={p} taille={58} />
                <Texte variante="petit" numberOfLines={1} style={styles.prenom}>{p.id === moi ? 'Toi' : p.prenom}</Texte>
                {p.id === sortie.createur_id && <Texte variante="onglet" couleur="texteDoux" maxFontSizeMultiplier={1}>organise</Texte>}
              </Pressable>
            ))}
            {prete && etat === 'ouverte' && !passee && (
              <Pressable style={styles.personne} onPress={jeViens} disabled={enCours} accessibilityRole="button" accessibilityLabel="Rejoindre la sortie">
                <View style={styles.placeLibre}><Icone nom="plus" taille={22} poids="gras" /></View>
                <Texte variante="petit" style={styles.prenom}>Toi ?</Texte>
                {libres > 0 && <Texte variante="onglet" couleur="texteDoux" maxFontSizeMultiplier={1}>{libres} {libres > 1 ? 'places' : 'place'}</Texte>}
              </Pressable>
            )}
          </ScrollView>

          <View style={styles.corps}>
            {sortie.genre_requis && OUVERT_A[sortie.genre_requis] && (
              <View style={styles.reserve}>
                <Icone nom={sortie.genre_requis === 'femmes' ? 'gender-female' : 'gender-male'} taille={22} poids="gras" />
                <Texte variante="nom">{OUVERT_A[sortie.genre_requis]}</Texte>
              </View>
            )}

            <Texte variante="sousTitre" accessibilityRole="header" style={styles.titre}>Départ</Texte>
            <Pressable
              style={({ pressed }) => [styles.depart, pressed && exact && { opacity: 0.8 }]}
              onPress={exact ? ouvrirPlans : undefined} disabled={!exact}
              accessibilityRole={exact ? 'button' : undefined}
              accessibilityLabel={exact ? `Départ : ${lieu}. Ouvrir dans ${Platform.OS === 'ios' ? 'Plans' : 'la carte'}` : `Départ vers ${lieu}. Le point exact s'affiche quand tu t'inscris.`}
            >
              {situee && (
                <View pointerEvents="none" key={exact ? 'exact' : 'zone'}>
                  <Carte
                    style={styles.carte}
                    initialRegion={exact
                      ? { latitude: exact.latitude, longitude: exact.longitude, latitudeDelta: 0.012, longitudeDelta: 0.012 }
                      : { latitude: sortie.latitude!, longitude: sortie.longitude!, latitudeDelta: 0.03, longitudeDelta: 0.03 }}
                    scrollEnabled={false} zoomEnabled={false}
                  >
                    {exact
                      ? <Marker coordinate={{ latitude: exact.latitude, longitude: exact.longitude }} pinColor={c.accent} />
                      : <Circle center={{ latitude: sortie.latitude!, longitude: sortie.longitude! }} radius={RAYON_RDV} strokeWidth={2} strokeColor={c.accent} fillColor={MARQUE.zone} />}
                  </Carte>
                </View>
              )}
              <View style={styles.lieu}>
                <Icone nom="map-pin" taille={22} poids="plein" />
                <View style={{ flex: 1 }}>
                  <Texte variante="nom">{lieu}</Texte>
                  {!exact && <Texte variante="petit" couleur="texteDoux">Le point exact s’affiche quand tu t’inscris.</Texte>}
                </View>
                {exact && <Icone nom="caret-right" taille={18} poids="gras" couleur={c.texteDoux} />}
              </View>
            </Pressable>

            {!!sortie.description?.trim() && (
              <>
                <Texte variante="sousTitre" accessibilityRole="header" style={styles.titre}>En deux mots</Texte>
                <Texte>{sortie.description.trim()}</Texte>
              </>
            )}
          </View>

          <View style={[styles.actions, { top: haut + 6 }]} pointerEvents="box-none">
            <BoutonRond icone="arrow-left" libelle="Retour" surPhoto onPress={onBack} />
            <BoutonRond icone="share-network" libelle="Partager" surPhoto onPress={partager} />
          </View>
        </ScrollView>

        {/* Quand la photo est passée, une barre prend le relais : on peut toujours revenir en arrière. */}
        {defile && (
          <View style={[styles.barreHaut, { paddingTop: haut }]}>
            <Pressable style={styles.barreBouton} onPress={onBack} accessibilityRole="button" accessibilityLabel="Retour">
              <Icone nom="arrow-left" taille={24} poids="gras" />
            </Pressable>
            <Texte variante="nom" numberOfLines={1} style={styles.barreTitre}>{titreSortie(sortie)}</Texte>
            <Pressable style={styles.barreBouton} onPress={partager} accessibilityRole="button" accessibilityLabel="Partager">
              <Icone nom="share-network" taille={23} />
            </Pressable>
          </View>
        )}

        <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
          {!prete ? (
            <Bouton titre="" enCours />
          ) : passee ? (
            <View style={styles.rangBoutons}>
              <View style={[styles.complet, { flex: 1 }]}><Texte variante="bouton" couleur="texteDoux">Sortie terminée</Texte></View>
              {etat === 'organise' && corbeille}
            </View>
          ) : etat === 'organise' ? (
            <View style={styles.rangBoutons}>
              <Bouton titre="Modifier ma sortie" icone="pencil-simple" style={{ flex: 1 }} onPress={() => setModifier(true)} />
              {corbeille}
            </View>
          ) : etat === 'inscrit' ? (
            <View style={styles.rangBoutons}>
              <View style={styles.inscrit} accessible accessibilityLabel="Tu y vas">
                <Icone nom="check" taille={22} poids="gras" couleur={MARQUE.blanc} />
                <Texte variante="bouton" couleur="surAccent">Tu y vas</Texte>
              </View>
              <Bouton titre="Je ne viens plus" genre="discret" enCours={enCours} onPress={jeNeViensPlus} />
            </View>
          ) : etat === 'complet' ? (
            <View style={styles.complet}><Texte variante="bouton" couleur="texteDoux">Complet</Texte></View>
          ) : (
            <Bouton titre="Je viens" enCours={enCours} onPress={jeViens} />
          )}
        </View>
      </View>
    </SwipeBack>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  actions: { position: 'absolute', left: MARGE, right: MARGE, flexDirection: 'row', justifyContent: 'space-between' },
  barreHaut: { position: 'absolute', top: 0, left: 0, right: 0, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, backgroundColor: c.fond, borderBottomWidth: 1, borderBottomColor: c.filet },
  barreBouton: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  barreTitre: { flex: 1, textAlign: 'center' },
  bandeau: { backgroundColor: c.accent, paddingHorizontal: MARGE, paddingTop: 16, paddingBottom: 20, gap: 8 },
  sport: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  corps: { paddingHorizontal: MARGE, paddingTop: 22, gap: 14 },
  chiffres: { flexDirection: 'row' },
  chiffre: { flex: 1 },
  chiffreSuivant: { borderLeftWidth: 1, borderLeftColor: c.filet, paddingLeft: 16 },
  titre: { marginTop: 8 },
  titreRang: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 12 },
  gens: { paddingHorizontal: MARGE - 8, paddingTop: 14, minHeight: 112 },
  personne: { width: 76, alignItems: 'center' },
  prenom: { marginTop: 7, maxWidth: 72 },
  placeLibre: { width: 58, height: 58, borderRadius: 29, borderWidth: 2, borderStyle: 'dashed', borderColor: c.texteDoux, alignItems: 'center', justifyContent: 'center' },
  reserve: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: c.surface, borderRadius: RAYONS.vignette, padding: 14 },
  depart: { borderRadius: RAYONS.carte, overflow: 'hidden', backgroundColor: c.surface },
  carte: { height: 150, width: '100%' },
  lieu: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingVertical: 15 },
  pied: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.fond, borderTopWidth: 1, borderTopColor: c.filet, paddingHorizontal: MARGE, paddingTop: 12 },
  rangBoutons: { flexDirection: 'row', gap: 10 },
  corbeille: { width: 56, height: 56, borderRadius: RAYONS.bouton, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  inscrit: { flex: 1, height: 56, borderRadius: RAYONS.bouton, backgroundColor: c.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  complet: { height: 56, borderRadius: RAYONS.bouton, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
}));
