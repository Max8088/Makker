import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { NOMS_ETATS, NIVEAUX, etatSortie, heureCourte, infosSport, jourCourt, places, resume, titreSortie, type SortieAffichee } from '../lib/sorties';
import { photoDeSortie } from '../lib/photos';
import { MARGE, MARQUE, POLICES, RAYONS, creerStyles, useCouleurs } from '../theme';
import { PileAvatars } from './Avatars';
import Niveau from './Niveau';
import PhotoCadree from './PhotoCadree';
import Icone from './ui/Icone';
import Texte from './ui/Texte';

const VIGNETTE = 86;

/** Une sortie en une ligne, pour que la liste reste lisible même avec trente sorties. */
export default function LigneSortie({ sortie, moi, onOuvrir, avecJour }: {
  sortie: SortieAffichee; moi: string | null; onOuvrir: () => void;
  /** Montre le jour à la place de l'heure, quand la liste n'est pas déjà rangée par jour. */
  avecJour?: boolean;
}) {
  const c = useCouleurs();
  const styles = useStyles();
  const etat = etatSortie(sortie, moi);
  const heure = avecJour ? jourCourt(sortie.debut) : heureCourte(sortie.debut);
  const titre = titreSortie(sortie);
  return (
    <Pressable
      onPress={onOuvrir}
      accessibilityRole="button"
      accessibilityLabel={[`${titre}, ${heure}`, infosSport(sortie.sport).nom, resume(sortie), NIVEAUX[sortie.niveau]?.nom, places(sortie), etat !== 'ouverte' && NOMS_ETATS[etat]].filter(Boolean).join('. ')}
      style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.7 }]}
    >
      <View style={styles.vignette}>
        <PhotoCadree mini photo={photoDeSortie(sortie)} sport={sortie.sport} largeur={VIGNETTE} hauteur={VIGNETTE} />
        {etat !== 'ouverte' && (
          <View style={[styles.bande, etat === 'complet' && styles.bandeComplet]}>
            <Texte variante="onglet" maxFontSizeMultiplier={1} numberOfLines={1} style={styles.bandeTexte}>{NOMS_ETATS[etat]}</Texte>
          </View>
        )}
      </View>
      <View style={styles.infos}>
        <View style={[styles.rang, styles.rangHaut]}>
          <Texte variante="nom" numberOfLines={2} style={styles.titre}>{titre}</Texte>
          <Texte variante="heure" numberOfLines={1} style={styles.heure}>{heure}</Texte>
        </View>
        <View style={styles.details}>
          <Icone nom={infosSport(sortie.sport).icone} taille={18} poids="gras" couleur={c.texte} />
          <Texte variante="detail" couleur="texteDoux" numberOfLines={1} style={styles.resume}>{resume(sortie)}</Texte>
        </View>
        <View style={styles.rang}>
          <View style={styles.qui}>
            <PileAvatars personnes={sortie.inscrits} taille={22} max={3} contour={c.fond} />
            <Texte variante="petit" couleur="texteDoux" numberOfLines={1}>{places(sortie)}</Texte>
          </View>
          <Niveau niveau={sortie.niveau} />
        </View>
      </View>
    </Pressable>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  ligne: { flexDirection: 'row', gap: 14, paddingHorizontal: MARGE, paddingVertical: 9 },
  vignette: { width: VIGNETTE, height: VIGNETTE, borderRadius: RAYONS.vignette, overflow: 'hidden' },
  bande: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent },
  bandeComplet: { backgroundColor: MARQUE.ardoise },
  bandeTexte: { color: MARQUE.blanc, fontSize: 12.5, fontFamily: POLICES.texteFort, lineHeight: 16 },
  infos: { flex: 1, minHeight: VIGNETTE, justifyContent: 'space-between', paddingVertical: 1, gap: 4 },
  rang: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  rangHaut: { alignItems: 'flex-start' },
  titre: { flexShrink: 1 },
  heure: { flexShrink: 0 },
  details: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  resume: { flexShrink: 1 },
  qui: { flexDirection: 'row', alignItems: 'center', gap: 8 },
}));
