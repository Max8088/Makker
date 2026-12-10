import React from 'react';
import { Pressable, View } from 'react-native';
import { TOUCHE, useCouleurs } from '../../theme';
import type { NomIcone } from '../../theme/icones';
import Icone from './Icone';
import Texte from './Texte';

type Props = {
  icone: NomIcone;
  /** Lu par VoiceOver. */
  libelle: string;
  onPress: () => void;
  /** Posé sur une photo : fond navy translucide, icône blanche. */
  surPhoto?: boolean;
  pastille?: number;
};

export default function BoutonRond({ icone, libelle, onPress, surPhoto, pastille = 0 }: Props) {
  const c = useCouleurs();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={pastille > 0 ? `${libelle}, ${pastille}` : libelle}
      hitSlop={4}
      style={({ pressed }) => ({
        width: TOUCHE, height: TOUCHE, borderRadius: TOUCHE / 2,
        alignItems: 'center', justifyContent: 'center',
        backgroundColor: surPhoto ? 'rgba(16,17,38,0.72)' : c.surface,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      <Icone nom={icone} taille={23} couleur={surPhoto ? '#FFFFFF' : c.texte} />
      {pastille > 0 && (
        <View style={{
          position: 'absolute', top: -3, right: -3, minWidth: 20, height: 20, borderRadius: 10,
          paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent,
          borderWidth: 1.5, borderColor: '#FFFFFF',
        }}>
          <Texte variante="onglet" style={{ color: c.surAccent, lineHeight: 15 }}>{pastille > 9 ? '9+' : pastille}</Texte>
        </View>
      )}
    </Pressable>
  );
}
