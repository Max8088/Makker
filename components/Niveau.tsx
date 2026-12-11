import React from 'react';
import { View } from 'react-native';
import { NIVEAUX } from '../lib/sorties';
import { useCouleurs, type Variante } from '../theme';
import Texte from './ui/Texte';

/** Trois barres et le mot : « Intermédiaire ». */
export default function Niveau({ niveau, couleur, variante = 'petit', nom }: { niveau: string; couleur?: string; variante?: Variante; nom?: string }) {
  const c = useCouleurs();
  const n = NIVEAUX[niveau];
  if (!n) return null;
  const ton = couleur ?? c.texteDoux;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }} accessible accessibilityLabel={`Niveau ${(nom ?? n.nom).toLowerCase()}`}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 2, height: 14 }}>
        {[1, 2, 3].map(r => (
          <View key={r} style={{ width: 4, height: 4 + r * 3.3, borderRadius: 1.5, backgroundColor: ton, opacity: r <= n.rang ? 1 : 0.35 }} />
        ))}
      </View>
      <Texte variante={variante} numberOfLines={1} style={{ color: ton, flexShrink: 1 }}>{nom ?? n.nom}</Texte>
    </View>
  );
}
