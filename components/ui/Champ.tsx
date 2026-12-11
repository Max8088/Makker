import React, { useRef } from 'react';
import { Pressable, StyleSheet, TextInput, View, type TextInputProps } from 'react-native';
import { POLICES, RAYONS, TOUCHE, creerStyles, useCouleurs } from '../../theme';
import type { NomIcone } from '../../theme/icones';
import { useMontrerChamp } from './FormulaireDefilant';
import Icone from './Icone';

type Props = TextInputProps & {
  icone?: NomIcone;
  onEffacer?: () => void;
  /** Petit bouton à droite du champ, par exemple pour montrer le mot de passe. */
  bouton?: { icone: NomIcone; libelle: string; onPress: () => void };
};

/** Champ de saisie. */
export default function Champ({ icone, onEffacer, bouton, style, multiline, onFocus, ...reste }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const boite = useRef<React.ComponentRef<typeof View>>(null);
  const montrer = useMontrerChamp();
  return (
    <View ref={boite} collapsable={false} style={[styles.boite, multiline && styles.haute]}>
      {icone && <Icone nom={icone} taille={21} couleur={c.texteDoux} />}
      <TextInput
        {...reste} multiline={multiline} maxFontSizeMultiplier={1.2}
        onFocus={e => { montrer(boite.current); onFocus?.(e); }}
        placeholderTextColor={c.texteDoux} selectionColor={c.accent} keyboardAppearance={c.sombre ? 'dark' : 'light'}
        style={[styles.texte, multiline && styles.texteHaut, style]}
      />
      {onEffacer && !!reste.value && (
        <Pressable onPress={onEffacer} style={styles.effacer} accessibilityRole="button" accessibilityLabel="Effacer">
          <Icone nom="x" taille={18} poids="gras" couleur={c.texteDoux} />
        </Pressable>
      )}
      {bouton && (
        <Pressable onPress={bouton.onPress} style={styles.effacer} accessibilityRole="button" accessibilityLabel={bouton.libelle}>
          <Icone nom={bouton.icone} taille={23} couleur={c.texteDoux} />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  boite: { minHeight: 54, borderRadius: RAYONS.bouton, backgroundColor: c.surface, flexDirection: 'row', alignItems: 'center', paddingLeft: 16, gap: 10 },
  haute: { minHeight: 96, alignItems: 'flex-start' },
  texte: { flex: 1, minHeight: 54, paddingRight: 16, fontFamily: POLICES.texte, fontSize: 16, color: c.texte },
  texteHaut: { paddingTop: 15, paddingBottom: 15, minHeight: 96, textAlignVertical: 'top' },
  effacer: { width: TOUCHE, height: 54, alignItems: 'center', justifyContent: 'center', marginLeft: -16 },
}));
