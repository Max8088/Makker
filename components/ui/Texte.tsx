import React from 'react';
import { Platform, StyleSheet, Text, type TextProps, type TextStyle } from 'react-native';
import { POLICES, TYPO, useCouleurs, type Couleurs, type Variante } from '../../theme';

type Props = TextProps & {
  variante?: Variante;
  /** Nom d'une couleur du thème. */
  couleur?: Exclude<keyof Couleurs, 'sombre'>;
};

/** Hauteur naturelle d'une ligne en Space Grotesk, pour une taille de 1. */
const LIGNE_TITRE = 1.276;

/**
 * Nos titres ont des lignes serrées. Dans ce cas, l'iPhone remonte le texte dans sa ligne au lieu de le centrer (et peut
 * couper un accent). On le redescend de la moitié de l'écart, sans changer la place qu'il occupe.
 */
function recentrer(s: TextStyle): TextStyle | null {
  if (Platform.OS !== 'ios' || s.fontFamily !== POLICES.titre || !s.fontSize || !s.lineHeight) return null;
  const d = (s.fontSize * LIGNE_TITRE - s.lineHeight) / 2;
  if (d < 0.5) return null;
  const marge = (...valeurs: unknown[]) => valeurs.find((v): v is number => typeof v === 'number') ?? 0;
  return {
    paddingTop: marge(s.paddingTop, s.paddingVertical, s.padding) + 2 * d,
    marginTop: marge(s.marginTop, s.marginVertical, s.margin) - d,
    marginBottom: marge(s.marginBottom, s.marginVertical, s.margin) - d,
  };
}

/** Tous les textes de l'app. La taille suit le réglage de l'iPhone, dans une limite qui ne casse pas la page. */
export default function Texte({ variante = 'corps', couleur = 'texte', style, ...reste }: Props) {
  const c = useCouleurs();
  const base = [TYPO[variante], { color: c[couleur] }, style];
  return <Text maxFontSizeMultiplier={1.2} {...reste} style={[base, recentrer(StyleSheet.flatten(base) as TextStyle)]} />;
}
