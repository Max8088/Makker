import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { LISTE_NIVEAUX, NIVEAUX, repere, type Niveau } from '../lib/niveaux';
import { RAYONS, creerStyles, useCouleurs } from '../theme';
import Texte from './ui/Texte';

/** Débutant, Intermédiaire ou Confirmé, avec ce que ça veut dire en chiffres pour ce sport. */
export default function ChoixNiveau({ sport, valeur, onChange }: { sport: string; valeur: string; onChange: (n: Niveau) => void }) {
  const c = useCouleurs();
  const styles = useStyles();
  const chiffres = repere(sport, valeur);
  return (
    <View style={styles.page}>
      <View style={styles.rang}>
        {LISTE_NIVEAUX.map(id => {
          const actif = valeur === id;
          const couleur = actif ? c.surAccent : c.texte;
          return (
            <Pressable
              key={id} style={[styles.niveau, actif && styles.actif]} onPress={() => onChange(id)}
              accessibilityRole="button" accessibilityState={{ selected: actif }} accessibilityLabel={[NIVEAUX[id].nom, repere(sport, id)].filter(Boolean).join(', ')}
            >
              <View style={styles.barres}>
                {[1, 2, 3].map(r => <View key={r} style={{ width: 6, height: 6 + r * 5, borderRadius: 2, backgroundColor: couleur, opacity: r <= NIVEAUX[id].rang ? 1 : 0.3 }} />)}
              </View>
              <Texte variante="petit" maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: couleur }}>{NIVEAUX[id].nom}</Texte>
            </Pressable>
          );
        })}
      </View>
      {chiffres && <Texte variante="detail" couleur="texteDoux" style={styles.repere}>{NIVEAUX[valeur].nom} : {chiffres}</Texte>}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { gap: 10 },
  rang: { flexDirection: 'row', gap: 8 },
  niveau: { flex: 1, height: 78, borderRadius: RAYONS.bouton, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', gap: 8 },
  actif: { backgroundColor: c.accent },
  barres: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 22 },
  repere: { textAlign: 'center' },
}));
