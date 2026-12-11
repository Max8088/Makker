import React from 'react';
import { Alert, Linking, Pressable, Share, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { invitation, lienWhatsApp } from '../../lib/partage';
import type { SortieAffichee } from '../../lib/sorties';
import { MARGE, RAYONS, TOUCHE, creerStyles } from '../../theme';
import AfficheStory from '../AfficheStory';
import Bouton from '../ui/Bouton';
import Icone from '../ui/Icone';
import Texte from '../ui/Texte';

type Props = { sortie: SortieAffichee; onFermer: () => void; onVoir: () => void };

/** Après la publication : l'affiche de la sortie, prête à partager. */
export default function VoiciTonAffiche({ sortie, onFermer, onVoir }: Props) {
  const styles = useStyles();
  const { top: haut, bottom: bas } = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const hauteurAffiche = height - haut - Math.max(bas, 16) - 64 - 206;
  const largeur = Math.round(Math.min((hauteurAffiche * 9) / 16, width - 80));

  const whatsapp = () => {
    Linking.openURL(lienWhatsApp(sortie)).catch(e => {
      console.error('Erreur WhatsApp:', e);
      Alert.alert('WhatsApp ne s’ouvre pas', 'Utilise « Partager » à la place.');
    });
  };
  const partager = async () => {
    try {
      await Share.share({ message: invitation(sortie) });
    } catch (e) {
      console.error('Erreur partage:', e);
    }
  };

  return (
    <View style={styles.page}>
      <View style={[styles.entete, { paddingTop: haut + 4 }]}>
        <Texte variante="titre" accessibilityRole="header" style={styles.titre}>Voici ton affiche</Texte>
        <Pressable style={styles.fermer} onPress={onFermer} accessibilityRole="button" accessibilityLabel="Fermer">
          <Icone nom="x" taille={22} poids="gras" />
        </Pressable>
      </View>
      <View style={styles.centre}>
        <View style={styles.affiche}><AfficheStory sortie={sortie} largeur={largeur} /></View>
      </View>
      <View style={[styles.boutons, { paddingBottom: Math.max(bas, 16) }]}>
        <Bouton titre="Envoyer sur WhatsApp" icone="whatsapp-logo" onPress={whatsapp} />
        <Bouton titre="Partager" genre="discret" icone="share-network" onPress={partager} />
        <Pressable style={styles.voir} onPress={onVoir} accessibilityRole="button">
          <Texte variante="bouton" couleur="texteDoux">Voir ma sortie</Texte>
        </Pressable>
      </View>
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: MARGE },
  titre: { fontSize: 29, lineHeight: 34 },
  fermer: { width: TOUCHE, height: TOUCHE, borderRadius: TOUCHE / 2, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  centre: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  affiche: { borderRadius: RAYONS.carte, overflow: 'hidden' },
  boutons: { paddingHorizontal: MARGE, gap: 10 },
  voir: { height: 46, alignItems: 'center', justifyContent: 'center' },
}));
