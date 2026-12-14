import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { creerStyles } from '../../theme';
import Icone from '../ui/Icone';
import Texte from '../ui/Texte';

type Props = {
  titre: string;
  detail?: string;
  /** Visages, à droite du titre. */
  visages?: React.ReactNode;
  onRetour: () => void;
  onTitre?: () => void;
  onMenu?: () => void;
};

/** Barre du haut d'une conversation. */
export default function EnteteChat({ titre, detail, visages, onRetour, onTitre, onMenu }: Props) {
  const styles = useStyles();
  const haut = useSafeAreaInsets().top;
  return (
    <View style={[styles.barre, { paddingTop: haut + 2 }]}>
      <Pressable style={styles.bouton} onPress={onRetour} accessibilityRole="button" accessibilityLabel="Retour">
        <Icone nom="arrow-left" taille={25} poids="gras" />
      </Pressable>
      <Pressable style={styles.milieu} onPress={onTitre} disabled={!onTitre} accessibilityRole={onTitre ? 'button' : 'header'}>
        <View style={{ flex: 1 }}>
          <Texte variante="corpsFort" numberOfLines={1}>{titre}</Texte>
          {!!detail && <Texte variante="petit" couleur="texteDoux" numberOfLines={1}>{detail}</Texte>}
        </View>
        {visages}
      </Pressable>
      {onMenu && (
        <Pressable style={styles.bouton} onPress={onMenu} accessibilityRole="button" accessibilityLabel="Plus d’options">
          <Icone nom="dots-three" taille={27} poids="gras" />
        </Pressable>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  barre: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 8, backgroundColor: c.fond },
  bouton: { width: 48, height: 52, alignItems: 'center', justifyContent: 'center' },
  milieu: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingRight: 4 },
}));
