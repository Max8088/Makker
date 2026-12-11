import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BarreEtat from '../components/BarreEtat';
import { usePlaceBarre } from '../components/BarreOnglets';
import LigneSortie from '../components/LigneSortie';
import Niveau from '../components/Niveau';
import EnteteProfil, { HAUTEUR_PHOTO } from '../components/profil/EnteteProfil';
import Bouton from '../components/ui/Bouton';
import BoutonRond from '../components/ui/BoutonRond';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import { photoDeProfil } from '../lib/photos';
import { NIVEAUX_PERSONNE, bilan, chargerMonProfil, milliers, type Profil } from '../lib/profils';
import { ajouterInscrits, avecDelai, estAVenir, infosSport, sortiesDe, type Sortie, type SortieAffichee } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, TOUCHE, creerStyles, useCouleurs } from '../theme';
import RideDetailScreen from './RideDetailScreen';
import SettingsScreen from './SettingsScreen';

/** Nombre de sorties montrées avant « Voir les … ». */
const VISIBLES = 3;

/** Mon profil : ce que j'ai fait, et ce qui m'attend. */
export default function ProfileScreen() {
  const c = useCouleurs();
  const styles = useStyles();
  const navigation = useNavigation<any>();
  const haut = useSafeAreaInsets().top;
  const placeBarre = usePlaceBarre();

  const [profil, setProfil] = useState<Profil | null>(null);
  const [passees, setPassees] = useState<Sortie[]>([]);
  const [aVenir, setAVenir] = useState<SortieAffichee[]>([]);
  const [erreur, setErreur] = useState(false);
  const [rafraichit, setRafraichit] = useState(false);
  const [toutes, setToutes] = useState(false);
  const [reglages, setReglages] = useState(false);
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
      const [p, sorties] = await avecDelai(Promise.all([chargerMonProfil(id), sortiesDe(id)]));
      const prochaines = await avecDelai(ajouterInscrits(sorties.filter(estAVenir)));
      if (!monte.current) return;
      setProfil(p);
      setPassees(sorties.filter(s => !estAVenir(s)));
      setAVenir(prochaines.sort((a, b) => a.debut.getTime() - b.debut.getTime()));
      setErreur(false);
    } catch (e) {
      console.error('Erreur chargement du profil:', e);
      if (monte.current) setErreur(true);
    } finally {
      if (monte.current) setRafraichit(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  const chiffres = useMemo(() => {
    const b = bilan(passees);
    return [
      { valeur: milliers(b.sorties), nom: b.sorties > 1 ? 'sorties' : 'sortie' },
      { valeur: milliers(b.km), nom: 'km' },
      { valeur: milliers(b.denivele), nom: 'm de dénivelé' },
    ];
  }, [passees]);

  if (!profil) {
    return (
      <View style={[styles.page, { paddingTop: haut }]}>
        <BarreEtat surFondClair={!c.sombre} />
        {erreur && (
          <View style={styles.message}>
            <Texte variante="titre">Impossible de charger ton profil</Texte>
            <Texte couleur="texteDoux">Vérifie ta connexion, puis réessaie.</Texte>
            <Bouton titre="Réessayer" icone="arrow-clockwise" onPress={() => { setErreur(false); charger(); }} />
          </View>
        )}
      </View>
    );
  }

  const sport = profil.sport_principal ? infosSport(profil.sport_principal) : null;
  const montrees = toutes ? aVenir : aVenir.slice(0, VISIBLES);
  const photo = photoDeProfil(profil);

  return (
    <View style={styles.page}>
      {!ouverte && !reglages && <BarreEtat surFondClair={defile ? !c.sombre : !!photo.hautClair && (photoAffichee || !c.sombre)} />}
      <ScrollView
        contentContainerStyle={{ paddingBottom: placeBarre }} scrollEventThrottle={32}
        onScroll={e => {
          const passe = e.nativeEvent.contentOffset.y > HAUTEUR_PHOTO;
          if (passe !== defile) setDefile(passe);
        }}
        refreshControl={<RefreshControl refreshing={rafraichit} tintColor={c.accent} progressViewOffset={haut} onRefresh={() => { setRafraichit(true); charger(); }} />}
      >
        <EnteteProfil profil={profil} onPhotoAffichee={setPhotoAffichee} onAvatar={() => setReglages(true)} />

        <View style={styles.corps}>
          <View style={styles.puces}>
            {sport && (
              <View style={styles.puce}>
                <Icone nom={sport.icone} taille={21} poids="gras" />
                <Texte variante="detailFort">{sport.nom}</Texte>
              </View>
            )}
            {profil.niveau && (
              <View style={styles.puce}>
                <Niveau niveau={profil.niveau} nom={NIVEAUX_PERSONNE[profil.niveau]} couleur={c.texte} variante="detailFort" />
              </View>
            )}
          </View>

          {passees.length > 0 && <View style={styles.chiffres}>
            {chiffres.map((x, i) => (
              <View key={x.nom} style={[styles.chiffre, i > 0 && styles.chiffreSuivant, i === 2 && { flex: 1.3 }]}>
                <Texte variante="chiffre" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{x.valeur}</Texte>
                <Texte variante="detail" couleur="texteDoux">{x.nom}</Texte>
              </View>
            ))}
          </View>}

          <Texte variante="sousTitre" accessibilityRole="header" style={styles.titre}>Mes prochaines sorties</Texte>
        </View>

        {montrees.map(s => <LigneSortie key={s.id} avecJour sortie={s} moi={profil.id} onOuvrir={() => setOuverte(s)} />)}

        <View style={styles.suite}>
          {aVenir.length === 0 ? (
            <>
              <Texte couleur="texteDoux">Rien de prévu pour l’instant.</Texte>
              <Bouton compact titre="Trouver une sortie" onPress={() => navigation.navigate('Feed')} style={styles.bouton} />
            </>
          ) : aVenir.length > montrees.length && (
            <Bouton compact genre="discret" titre={`Voir les ${aVenir.length} sorties`} onPress={() => setToutes(true)} style={styles.bouton} />
          )}
        </View>

        <View style={[styles.actions, { top: haut + 6 }]} pointerEvents="box-none">
          <BoutonRond icone="gear-six" libelle="Réglages" surPhoto onPress={() => setReglages(true)} />
        </View>
      </ScrollView>

      {defile && <View style={[styles.bandeHaut, { height: haut }]} pointerEvents="none" />}
      {ouverte && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <RideDetailScreen sortie={ouverte} onBack={() => { setOuverte(null); charger(); }} />
        </View>
      )}
      {reglages && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <SettingsScreen profil={profil} onBack={() => setReglages(false)} onModifie={charger} />
        </View>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  message: { paddingHorizontal: MARGE, paddingTop: 60, gap: 12 },
  corps: { paddingHorizontal: MARGE },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 18 },
  puce: { height: TOUCHE, borderRadius: TOUCHE / 2, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: c.surface },
  chiffres: { flexDirection: 'row', marginTop: 26 },
  chiffre: { flex: 1 },
  chiffreSuivant: { borderLeftWidth: 1, borderLeftColor: c.filet, paddingLeft: 16 },
  titre: { marginTop: 30, marginBottom: 6 },
  suite: { paddingHorizontal: MARGE, paddingTop: 8, gap: 14 },
  bouton: { alignSelf: 'flex-start' },
  actions: { position: 'absolute', right: MARGE },
  bandeHaut: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: c.fond },
}));
