import React from 'react';
import { Text, type TextProps } from 'react-native';
import { TYPO, useCouleurs, type Couleurs, type Variante } from '../../theme';

type Props = TextProps & {
  variante?: Variante;
  /** Nom d'une couleur du thème. */
  couleur?: Exclude<keyof Couleurs, 'sombre'>;
};

/** Tous les textes de l'app. La taille suit le réglage de l'iPhone, dans une limite qui ne casse pas la page. */
export default function Texte({ variante = 'corps', couleur = 'texte', style, ...reste }: Props) {
  const c = useCouleurs();
  return <Text maxFontSizeMultiplier={1.2} {...reste} style={[TYPO[variante], { color: c[couleur] }, style]} />;
}
