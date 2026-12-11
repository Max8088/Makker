import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { photoDeSortie } from '../lib/photos';
import { NOMS_ETATS, etatSortie, heureCourte, jourCourt, places, resume, titreSortie, type SortieAffichee } from '../lib/sorties';
import { MARQUE, POLICES, RAYONS, creerStyles } from '../theme';
import { PileAvatars } from './Avatars';
import PhotoCadree from './PhotoCadree';
import Texte from './ui/Texte';

export const HAUTEUR_CARTE = 146;

/** Une sortie en petite affiche, en bas de la carte. */
export default function CarteSortie({ sortie, moi, largeur, onOuvrir }: { sortie: SortieAffichee; moi: string | null; largeur: number; onOuvrir: () => void }) {
  const styles = useStyles();
  const etat = etatSortie(sortie, moi);
  const quand = `${jourCourt(sortie.debut)}, ${heureCourte(sortie.debut)}`;
  return (
    <Pressable
      onPress={onOuvrir} style={({ pressed }) => [styles.carte, { width: largeur }, pressed && { opacity: 0.88 }]}
      accessibilityRole="button" accessibilityLabel={[titreSortie(sortie), quand, resume(sortie), places(sortie), etat !== 'ouverte' && NOMS_ETATS[etat]].filter(Boolean).join('. ')}
    >
      <View>
        <PhotoCadree mini photo={photoDeSortie(sortie)} sport={sortie.sport} largeur={98} hauteur={HAUTEUR_CARTE} />
        {etat !== 'ouverte' && (
          <View style={styles.bande}><Texte variante="onglet" maxFontSizeMultiplier={1} numberOfLines={1} style={styles.bandeTexte}>{NOMS_ETATS[etat]}</Texte></View>
        )}
      </View>
      <View style={styles.infos}>
        <Texte variante="sousTitre" couleur="surAccent" numberOfLines={1}>{quand}</Texte>
        <Texte variante="nom" couleur="surAccent" numberOfLines={1}>{titreSortie(sortie)}</Texte>
        <Texte variante="detail" couleur="surAccentDoux" numberOfLines={1}>{resume(sortie)}</Texte>
        <View style={styles.qui}>
          <PileAvatars personnes={sortie.inscrits} taille={24} max={3} contour={styles.carte.backgroundColor} />
          <Texte variante="detail" couleur="surAccentDoux" numberOfLines={1} style={{ flexShrink: 1 }}>{places(sortie)}</Texte>
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  carte: { height: HAUTEUR_CARTE, borderRadius: RAYONS.carte, overflow: 'hidden', flexDirection: 'row', backgroundColor: c.accent },
  bande: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 26, alignItems: 'center', justifyContent: 'center', backgroundColor: MARQUE.navy },
  bandeTexte: { color: MARQUE.blanc, fontSize: 12.5, fontFamily: POLICES.texteFort, lineHeight: 16 },
  infos: { flex: 1, paddingHorizontal: 15, paddingTop: 14, paddingBottom: 13, gap: 4 },
  qui: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 'auto' },
}));
