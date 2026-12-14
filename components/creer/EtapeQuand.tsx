import React, { useMemo, useState } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { texteHeure, type Brouillon } from '../../lib/brouillon';
import { RYTHMES } from '../../lib/series';
import { MARGE, MARQUE, RAYONS, creerStyles, useCouleurs } from '../../theme';
import Bouton from '../ui/Bouton';
import Icone from '../ui/Icone';
import Puce from '../ui/Puce';
import Texte from '../ui/Texte';

const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOMENTS = [
  { nom: 'Matin', minutes: 9 * 60 }, { nom: 'Midi', minutes: 12 * 60 + 30 },
  { nom: 'Après-midi', minutes: 14 * 60 }, { nom: 'Soir', minutes: 18 * 60 + 30 },
];
const PAS = 15;

type Props = { b: Brouillon; changer: (b: Brouillon) => void };

/** Étape 2 : le jour, l'heure, et à la création, si la sortie se répète. */
export default function EtapeQuand({ b, changer, nouvelle }: Props & { nouvelle?: boolean }) {
  const c = useCouleurs();
  const styles = useStyles();
  const [choix, setChoix] = useState<'date' | 'time' | null>(null);

  const jours = useMemo(() => {
    const auj = new Date(); auj.setHours(0, 0, 0, 0);
    return Array.from({ length: 14 }, (_, i) => new Date(auj.getFullYear(), auj.getMonth(), auj.getDate() + i));
  }, []);
  const ailleurs = b.jour && !jours.some(j => j.toDateString() === b.jour!.toDateString());

  const bouger = (n: number) => changer({ ...b, minutes: Math.min(23 * 60 + 45, Math.max(5 * 60, Math.round((b.minutes + n) / PAS) * PAS)) });

  const pastille = (actif: boolean, haut: string, bas: React.ReactNode, onPress: () => void, libelle: string, cle: string) => (
    <Pressable
      key={cle} style={[styles.jour, actif && styles.jourActif]} onPress={onPress}
      accessibilityRole="button" accessibilityState={{ selected: actif }} accessibilityLabel={libelle}
    >
      <Texte variante="petit" maxFontSizeMultiplier={1} couleur={actif ? 'surAccentDoux' : 'texteDoux'}>{haut}</Texte>
      {bas}
    </Pressable>
  );
  const numero = (n: number, actif: boolean) => <Texte variante="titre" maxFontSizeMultiplier={1} couleur={actif ? 'surAccent' : 'texte'}>{n}</Texte>;

  return (
    <View style={styles.page}>
      <Texte variante="titre" accessibilityRole="header">Quand pars-tu ?</Texte>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bande} contentContainerStyle={styles.jours}>
        {ailleurs && pastille(true, JOURS[b.jour!.getDay()], numero(b.jour!.getDate(), true), () => setChoix('date'), b.jour!.toLocaleDateString('fr-FR'), 'ailleurs')}
        {jours.map((j, i) => {
          const actif = j.toDateString() === b.jour?.toDateString();
          return pastille(actif, i === 0 ? 'Auj.' : JOURS[j.getDay()], numero(j.getDate(), actif), () => changer({ ...b, jour: j }), j.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }), String(i));
        })}
        {pastille(false, 'Autre', <Icone nom="calendar-blank" taille={24} />, () => setChoix('date'), 'Choisir une autre date', 'autre')}
      </ScrollView>

      <View style={styles.heure}>
        <Pressable style={styles.rond} onPress={() => bouger(-PAS)} accessibilityRole="button" accessibilityLabel="Partir plus tôt">
          <Icone nom="minus" taille={26} poids="gras" />
        </Pressable>
        <Pressable onPress={() => setChoix('time')} accessibilityRole="button" accessibilityLabel={`Départ à ${texteHeure(b.minutes)}. Toucher pour choisir l'heure.`}>
          <Texte maxFontSizeMultiplier={1} style={styles.grandeHeure} variante="affiche">{texteHeure(b.minutes)}</Texte>
        </Pressable>
        <Pressable style={styles.rond} onPress={() => bouger(PAS)} accessibilityRole="button" accessibilityLabel="Partir plus tard">
          <Icone nom="plus" taille={26} poids="gras" />
        </Pressable>
      </View>

      <View style={styles.moments}>
        {MOMENTS.map(m => <Puce key={m.nom} titre={m.nom} active={b.minutes === m.minutes} onPress={() => changer({ ...b, minutes: m.minutes })} />)}
      </View>

      {nouvelle && (
        <View style={styles.repete}>
          <Texte variante="sousTitre" accessibilityRole="header">Ça se répète ?</Texte>
          <View style={styles.moments}>
            {RYTHMES.map(r => <Puce key={r.id} titre={r.nom} active={b.rythme === r.id} onPress={() => changer({ ...b, rythme: r.id })} />)}
          </View>
          {b.rythme > 0 && (
            <Texte variante="petit" couleur="texteDoux">
              Les dates des 8 prochaines semaines sont publiées tout de suite, puis la série se prolonge toute seule. Chaque date a ses inscrits et sa discussion.
            </Texte>
          )}
        </View>
      )}

      {choix && <Selecteur b={b} mode={choix} changer={changer} fermer={() => setChoix(null)} />}
    </View>
  );
}

/** Le calendrier ou la roulette de l'iPhone. */
function Selecteur({ b, mode, changer, fermer }: Props & { mode: 'date' | 'time'; fermer: () => void }) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  const [valeur, setValeur] = useState(() => {
    const d = new Date(b.jour ?? new Date());
    d.setHours(Math.floor(b.minutes / 60), b.minutes % 60, 0, 0);
    return d;
  });
  const valider = (d: Date) => {
    changer(mode === 'date'
      ? { ...b, jour: new Date(d.getFullYear(), d.getMonth(), d.getDate()) }
      : { ...b, minutes: d.getHours() * 60 + d.getMinutes() });
    fermer();
  };

  if (Platform.OS === 'android') {
    return <DateTimePicker value={valeur} mode={mode} is24Hour minimumDate={mode === 'date' ? new Date() : undefined} onValueChange={(_, d) => valider(d)} onDismiss={fermer} />;
  }
  return (
    <Modal transparent animationType="slide" onRequestClose={fermer}>
      <Pressable style={styles.ombre} onPress={fermer} accessibilityLabel="Fermer" />
      <View style={[styles.feuille, { paddingBottom: Math.max(bas, 16) }]}>
        <DateTimePicker
          value={valeur} mode={mode} display={mode === 'date' ? 'inline' : 'spinner'} locale="fr-FR" minuteInterval={5}
          minimumDate={mode === 'date' ? new Date() : undefined} themeVariant={c.sombre ? 'dark' : 'light'} accentColor={MARQUE.lilas}
          onValueChange={(_, d) => setValeur(d)} style={mode === 'time' ? styles.roulette : undefined}
        />
        <Bouton titre="Valider" onPress={() => valider(valeur)} />
      </View>
    </Modal>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { gap: 18 },
  repete: { gap: 12, marginTop: 8 },
  bande: { marginHorizontal: -MARGE },
  jours: { paddingHorizontal: MARGE, gap: 8 },
  jour: { width: 64, height: 78, borderRadius: RAYONS.bouton, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', gap: 4 },
  jourActif: { backgroundColor: c.accent },
  heure: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  rond: { width: 58, height: 58, borderRadius: 29, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  grandeHeure: { fontSize: 54, lineHeight: 64, letterSpacing: -2 },
  moments: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  ombre: { ...StyleSheet.absoluteFill, backgroundColor: MARQUE.ombre },
  feuille: { marginTop: 'auto', backgroundColor: c.fond, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: MARGE, gap: 12 },
  roulette: { height: 190 },
}));
