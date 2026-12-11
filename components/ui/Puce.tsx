import React from 'react';
import { Pressable } from 'react-native';
import { TOUCHE, useCouleurs } from '../../theme';
import type { NomIcone } from '../../theme/icones';
import Icone from './Icone';
import Texte from './Texte';

type Props = { titre: string; icone?: NomIcone; active?: boolean; onPress: () => void };

/** Filtre à toucher (« Tout », « Route »…). */
export default function Puce({ titre, icone, active, onPress }: Props) {
  const c = useCouleurs();
  const texte = active ? c.surSelection : c.texte;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active }}
      style={({ pressed }) => ({
        height: TOUCHE, borderRadius: TOUCHE / 2, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 7,
        backgroundColor: active ? c.selection : c.surface, opacity: pressed ? 0.8 : 1,
      })}
    >
      {icone && <Icone nom={icone} taille={21} couleur={texte} poids="gras" />}
      <Texte variante="detailFort" style={{ color: texte, fontSize: 15 }}>{titre}</Texte>
    </Pressable>
  );
}
