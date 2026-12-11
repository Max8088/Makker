import React, { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import type { Point } from '../lib/carte';
import { infosSport } from '../lib/sorties';
import { MARQUE, creerStyles } from '../theme';
import Icone from './ui/Icone';

type Props = { point: Point; sport: string; choisie: boolean; titre: string; onPress: () => void };

/** Le départ d'une sortie sur la carte : un rond navy, ou violet et plus grand quand elle est choisie. */
export default function Epingle({ point, sport, choisie, titre, onPress }: Props) {
  const styles = useStyles();
  // Google Maps prend l'épingle en photo : il faut la reprendre quand elle change, puis arrêter (sinon la carte rame).
  const [suivre, setSuivre] = useState(true);
  useEffect(() => {
    setSuivre(true);
    const m = setTimeout(() => setSuivre(false), 500);
    return () => clearTimeout(m);
  }, [choisie, sport]);
  return (
    <Marker
      coordinate={point} anchor={{ x: 0.5, y: 0.5 }} zIndex={choisie ? 10 : 1} tracksViewChanges={suivre}
      onPress={e => { e.stopPropagation(); onPress(); }} accessibilityLabel={titre}
    >
      <View style={styles.cadre} collapsable={false}>
        <View style={[styles.rond, choisie && styles.choisie]}>
          <Icone nom={infosSport(sport).icone} taille={choisie ? 33 : 24} poids="gras" couleur={MARQUE.blanc} />
        </View>
      </View>
    </Marker>
  );
}

/** Ma position. */
export function MaPosition({ point }: { point: Point }) {
  const styles = useStyles();
  return (
    <Marker coordinate={point} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} accessibilityLabel="Ma position">
      <View style={styles.moi} collapsable={false}><View style={styles.point} /></View>
    </Marker>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  // Même cadre pour les deux tailles : l'épingle grandit sans bouger.
  cadre: { width: 68, height: 68, alignItems: 'center', justifyContent: 'center' },
  rond: { width: 46, height: 46, borderRadius: 23, borderWidth: 2, borderColor: MARQUE.blanc, backgroundColor: MARQUE.navy, alignItems: 'center', justifyContent: 'center' },
  choisie: { width: 64, height: 64, borderRadius: 32, borderWidth: 3, backgroundColor: c.accent },
  moi: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: MARQUE.blanc, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  point: { width: 9, height: 9, borderRadius: 5, backgroundColor: MARQUE.blanc },
}));
