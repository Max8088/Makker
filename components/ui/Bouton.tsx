import React from 'react';
import { ActivityIndicator, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { MARQUE, RAYONS, TOUCHE, useCouleurs } from '../../theme';
import type { NomIcone } from '../../theme/icones';
import Icone from './Icone';
import Texte from './Texte';

type Genre = 'principal' | 'clair' | 'discret' | 'contour';

type Props = {
  titre: string;
  onPress?: () => void;
  genre?: Genre;
  icone?: NomIcone;
  compact?: boolean;
  desactive?: boolean;
  enCours?: boolean;
  style?: StyleProp<ViewStyle>;
};

/**
 * principal : violet (sur le fond). clair : blanc (sur un bandeau violet).
 * discret : surface (action secondaire). contour : état, par exemple « Tu y vas ».
 */
export default function Bouton({ titre, onPress, genre = 'principal', icone, compact, desactive, enCours, style }: Props) {
  const c = useCouleurs();
  const fond = { principal: c.accent, clair: MARQUE.blanc, discret: c.surface, contour: 'transparent' }[genre];
  const texte = { principal: c.surAccent, clair: c.accent, discret: c.texte, contour: c.surAccent }[genre];
  const inactif = desactive || enCours;
  return (
    <Pressable
      onPress={onPress}
      disabled={inactif || !onPress}
      accessibilityRole="button"
      accessibilityState={{ disabled: !!inactif, busy: !!enCours }}
      style={({ pressed }) => [
        {
          height: compact ? TOUCHE + 2 : 56, borderRadius: compact ? RAYONS.vignette : RAYONS.bouton,
          paddingHorizontal: compact ? 22 : 20, backgroundColor: fond,
          flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9,
          opacity: desactive ? 0.4 : pressed ? 0.82 : 1,
        },
        genre === 'contour' && { borderWidth: 1.5, borderColor: c.surAccentDoux },
        style,
      ]}
    >
      {enCours ? <ActivityIndicator color={texte} /> : (
        <>
          {icone && <Icone nom={icone} taille={compact ? 19 : 23} couleur={texte} poids="gras" />}
          <Texte variante="bouton" numberOfLines={1} style={{ color: texte, fontSize: compact ? 16 : 17 }}>{titre}</Texte>
        </>
      )}
    </Pressable>
  );
}
