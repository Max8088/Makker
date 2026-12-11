import React from 'react';
import { Text } from 'react-native';
import { ICONES, type NomIcone } from '../../theme/icones';
import { useCouleurs } from '../../theme';

const FAMILLES = { trait: 'MakkerIcones', gras: 'MakkerIconesGras', plein: 'MakkerIconesPlein' } as const;

type Props = { nom: NomIcone; taille?: number; couleur?: string; poids?: keyof typeof FAMILLES };

/** Icône au trait. Décorative : le libellé accessible est porté par le bouton qui la contient. */
export default function Icone({ nom, taille = 24, couleur, poids = 'trait' }: Props) {
  const c = useCouleurs();
  return (
    <Text
      allowFontScaling={false}
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no"
      style={{
        fontFamily: FAMILLES[poids], fontSize: taille, lineHeight: taille,
        width: taille, height: taille, textAlign: 'center', color: couleur ?? c.texte,
      }}
    >
      {String.fromCodePoint(ICONES[nom])}
    </Text>
  );
}
