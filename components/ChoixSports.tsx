import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { photoDeSport } from '../lib/photos';
import type { SportPratique } from '../lib/profils';
import { LISTE_SPORTS, SPORTS, type Sport } from '../lib/sorties';
import { MARGE, MARQUE, RAYONS, creerStyles } from '../theme';
import ChoixNiveau from './ChoixNiveau';
import PhotoCadree from './PhotoCadree';
import Icone from './ui/Icone';
import Texte from './ui/Texte';

const ECART = 11;
const HAUTEUR = 126;

/** Un ou plusieurs sports, et un niveau pour chacun. Le premier choisi est le sport principal. */
export default function ChoixSports({ sports, onChange }: { sports: SportPratique[]; onChange: (s: SportPratique[]) => void }) {
  const styles = useStyles();
  const largeur = Math.floor((useWindowDimensions().width - MARGE * 2 - ECART) / 2);

  const toucher = (sport: Sport) => onChange(
    sports.some(s => s.sport === sport) ? sports.filter(s => s.sport !== sport) : [...sports, { sport, niveau: 'intermediaire' }],
  );

  return (
    <View style={styles.page}>
      <View style={styles.grille}>
        {LISTE_SPORTS.map(id => {
          const actif = sports.some(s => s.sport === id);
          return (
            <Pressable
              key={id} style={[styles.tuile, { width: largeur }, actif && styles.tuileActive]} onPress={() => toucher(id)}
              accessibilityRole="checkbox" accessibilityState={{ checked: actif }} accessibilityLabel={SPORTS[id].nomLong}
            >
              <PhotoCadree mini photo={photoDeSport(id)} sport={id} largeur={largeur} hauteur={HAUTEUR} />
              <View style={[styles.nom, actif && styles.nomActif]}>
                <Icone nom={SPORTS[id].icone} taille={21} poids="gras" couleur={MARQUE.blanc} />
                <Texte variante="detailFort" maxFontSizeMultiplier={1.1} style={styles.nomTexte}>{SPORTS[id].nom}</Texte>
                {actif && <Icone nom="check" taille={19} poids="gras" couleur={MARQUE.blanc} />}
              </View>
            </Pressable>
          );
        })}
      </View>
      {sports.map(s => (
        <View key={s.sport} style={styles.niveau}>
          <Texte variante="corpsFort">Ton niveau en {SPORTS[s.sport].enSport}</Texte>
          <ChoixNiveau sport={s.sport} valeur={s.niveau} onChange={niveau => onChange(sports.map(x => (x.sport === s.sport ? { ...x, niveau } : x)))} />
        </View>
      ))}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { gap: 24 },
  grille: { flexDirection: 'row', flexWrap: 'wrap', gap: ECART },
  tuile: { height: HAUTEUR, borderRadius: RAYONS.carte - 4, overflow: 'hidden', borderWidth: 3, borderColor: 'transparent' },
  tuileActive: { borderColor: c.selection },
  nom: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 42, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, backgroundColor: MARQUE.voile },
  nomActif: { backgroundColor: c.accent },
  nomTexte: { color: MARQUE.blanc, flex: 1, fontSize: 15.5 },
  niveau: { gap: 10 },
}));
