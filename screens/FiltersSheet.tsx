import React, { useState, useRef, useEffect } from 'react';
import { Animated, Modal, PanResponder, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Bouton from '../components/ui/Bouton';
import Puce from '../components/ui/Puce';
import Texte from '../components/ui/Texte';
import { defaultFilters, nombreFiltres, type Filters } from '../lib/filtres';
import { repere } from '../lib/niveaux';
import { LISTE_SPORTS, NIVEAUX, SPORTS } from '../lib/sorties';
import { MARGE, MARQUE, creerStyles, useCouleurs } from '../theme';
import type { NomIcone } from '../theme/icones';

export { defaultFilters, type Filters } from '../lib/filtres';

type Choix = { id: string; label: string; icone?: NomIcone };

const CHOIX_SPORTS: Choix[] = [{ id: 'all', label: 'Tous' }, ...LISTE_SPORTS.map(id => ({ id, label: SPORTS[id].nom, icone: SPORTS[id].icone }))];
const CHOIX_NIVEAUX: Choix[] = [{ id: 'all', label: 'Tous' }, ...Object.entries(NIVEAUX).map(([id, n]) => ({ id, label: n.nom }))];
const CHOIX_DATES: Choix[] = [
  { id: 'all', label: 'Toutes' }, { id: 'today', label: 'Aujourd’hui' }, { id: 'week', label: 'Cette semaine' }, { id: 'weekend', label: 'Ce week-end' },
];
const CHOIX_CRENEAUX: Choix[] = [
  { id: 'all', label: 'Tous' }, { id: 'matin', label: 'Matin' }, { id: 'aprem', label: 'Après-midi' }, { id: 'soir', label: 'Soir' }, { id: 'weekend', label: 'Week-end' },
];
const CHOIX_GENRES: Choix[] = [
  { id: 'all', label: 'Toutes' }, { id: 'mixte', label: 'Mixte' }, { id: 'femmes', label: 'Femmes' }, { id: 'hommes', label: 'Hommes' },
];
const DISTANCES = [10, 20, 30, 50, 75, 100, 150, 200];
const DENIVELES = [100, 300, 500, 800, 1200, 1800, 2500, 3000];

type Props = {
  visible: boolean;
  filters: Filters;
  onApply: (filters: Filters) => void;
  onClose: () => void;
};

export default function FiltersSheet({ visible, filters, onApply, onClose }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  const [local, setLocal] = useState<Filters>(filters);

  // À l'ouverture, la feuille repart des filtres en place.
  useEffect(() => { if (visible) setLocal(filters); }, [visible]);
  const translateY = useRef(new Animated.Value(0)).current;

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_, g) => g.dy > 10 && Math.abs(g.dx) < 30,
      onPanResponderMove: (_, g) => {
        if (g.dy > 0) translateY.setValue(g.dy);
      },
      onPanResponderRelease: (_, g) => {
        if (g.dy > 50) {
          Animated.timing(translateY, {
            toValue: 600,
            duration: 200,
            useNativeDriver: true,
          }).start(() => {
            translateY.setValue(0);
            onClose();
          });
        } else {
          Animated.spring(translateY, {
            toValue: 0,
            useNativeDriver: true,
          }).start();
        }
      },
    })
  ).current;

  const update = (key: keyof Filters, value: any) => {
    setLocal(prev => ({ ...prev, [key]: value }));
  };

  const handleApply = () => {
    onApply(local);
    onClose();
  };

  const handleReset = () => {
    setLocal(defaultFilters);
  };

  const activeCount = nombreFiltres(local);

  const groupe = (titre: string, cle: keyof Filters, choix: Choix[]) => (
    <View style={styles.section}>
      <Texte variante="corpsFort">{titre}</Texte>
      <View style={styles.puces}>
        {choix.map(x => (
          <Puce key={x.id} titre={x.label} icone={x.icone} active={local[cle] === x.id} onPress={() => update(cle, x.id)} />
        ))}
      </View>
    </View>
  );

  const echelle = (titre: string, cle: 'distanceMax' | 'deniveleMax', crans: number[], unite: string) => {
    const max = crans[crans.length - 1];
    const valeur = local[cle] >= max ? `${max}+ ${unite}` : `${local[cle]} ${unite}`;
    return (
      <View style={styles.section}>
        <View style={styles.rang}>
          <Texte variante="corpsFort">{titre}</Texte>
          <Texte variante="heure">{valeur}</Texte>
        </View>
        <View style={styles.crans}>
          {crans.map(v => (
            <Pressable
              key={v} style={styles.cranZone} onPress={() => update(cle, v)}
              accessibilityRole="button" accessibilityLabel={`${titre} ${v} ${unite}`} accessibilityState={{ selected: local[cle] === v }}
            >
              <View style={[styles.cran, local[cle] >= v && styles.cranActif]} />
            </Pressable>
          ))}
        </View>
      </View>
    );
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose} accessibilityLabel="Fermer les filtres" />

      <Animated.View style={[styles.sheet, { paddingBottom: Math.max(bas, 16), transform: [{ translateY }] }]} {...panResponder.panHandlers}>
        <View style={styles.poignee} />
        <View style={styles.rang}>
          <Texte variante="titre">Filtres</Texte>
          <Pressable onPress={handleReset} hitSlop={12} accessibilityRole="button">
            <Texte variante="detailFort" couleur="texteDoux">Réinitialiser</Texte>
          </Pressable>
        </View>

        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.contenu}>
          {groupe('Sport', 'sport', CHOIX_SPORTS)}
          {groupe('Niveau', 'niveau', CHOIX_NIVEAUX)}
          {repere(local.sport, local.niveau) && (
            <Texte variante="detail" couleur="texteDoux">{NIVEAUX[local.niveau].nom} en {SPORTS[local.sport as keyof typeof SPORTS].enSport} : {repere(local.sport, local.niveau)}</Texte>
          )}
          {groupe('Date', 'date', CHOIX_DATES)}
          {groupe('Créneau', 'creneau', CHOIX_CRENEAUX)}
          {echelle('Distance max', 'distanceMax', DISTANCES, 'km')}
          {echelle('Dénivelé max', 'deniveleMax', DENIVELES, 'm')}
          {groupe('Sorties ouvertes à', 'genre', CHOIX_GENRES)}
          <View style={styles.rang}>
            <Texte variante="corpsFort" style={{ flexShrink: 1 }}>Masquer les sorties complètes</Texte>
            <Switch
              value={local.placesDisponibles} onValueChange={v => update('placesDisponibles', v)}
              trackColor={{ true: c.accent, false: c.filet }} thumbColor={MARQUE.blanc} ios_backgroundColor={c.filet}
            />
          </View>
        </ScrollView>

        <Bouton titre={activeCount > 0 ? `Appliquer (${activeCount})` : 'Appliquer'} onPress={handleApply} />
      </Animated.View>
    </Modal>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, backgroundColor: MARQUE.ombre },
  sheet: {
    marginTop: 'auto', maxHeight: '86%', backgroundColor: c.fond, paddingHorizontal: MARGE, paddingTop: 10,
    borderTopLeftRadius: 28, borderTopRightRadius: 28, borderTopWidth: 1, borderColor: c.filet, gap: 14,
  },
  poignee: { width: 38, height: 5, borderRadius: 3, backgroundColor: c.filet, alignSelf: 'center' },
  contenu: { gap: 24, paddingVertical: 8 },
  section: { gap: 12 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  rang: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  crans: { flexDirection: 'row', gap: 4 },
  cranZone: { flex: 1, height: 44, justifyContent: 'center' },
  cran: { height: 10, borderRadius: 5, backgroundColor: c.surface },
  cranActif: { backgroundColor: c.accent },
}));
