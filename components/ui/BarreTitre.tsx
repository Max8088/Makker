import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { creerStyles } from '../../theme';
import type { NomIcone } from '../../theme/icones';
import Icone from './Icone';
import Texte from './Texte';

/** Barre du haut d'une page secondaire : le retour et le titre. */
export default function BarreTitre({ titre, onRetour, icone = 'arrow-left' }: { titre: string; onRetour: () => void; icone?: NomIcone }) {
  const styles = useStyles();
  const haut = useSafeAreaInsets().top;
  return (
    <View style={[styles.barre, { paddingTop: haut + 2 }]}>
      <Pressable style={styles.bouton} onPress={onRetour} accessibilityRole="button" accessibilityLabel={icone === 'x' ? 'Fermer' : 'Retour'}>
        <Icone nom={icone} taille={25} poids="gras" />
      </Pressable>
      <Texte variante="sousTitre" accessibilityRole="header" numberOfLines={1} style={{ flex: 1 }}>{titre}</Texte>
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  barre: { flexDirection: 'row', alignItems: 'center', paddingLeft: 8, paddingRight: 20, paddingBottom: 6, gap: 4, backgroundColor: c.fond },
  bouton: { width: 48, height: 52, alignItems: 'center', justifyContent: 'center' },
}));
