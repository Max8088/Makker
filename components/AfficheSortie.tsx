import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { NOMS_ETATS, compteARebours, etatSortie, infosSport, places, resume, titreAffiche, titreSortie, type SortieAffichee } from '../lib/sorties';
import { photoDeSortie } from '../lib/photos';
import { MARGE, MARQUE, creerStyles } from '../theme';
import { PileAvatars } from './Avatars';
import Niveau from './Niveau';
import { PhotoEntete } from './PhotoCadree';
import Bouton from './ui/Bouton';
import Icone from './ui/Icone';
import Texte from './ui/Texte';

type Props = {
  sortie: SortieAffichee;
  moi: string | null;
  largeur: number;
  hauteurPhoto: number;
  haut: number;
  enCours?: boolean;
  onOuvrir: () => void;
  onRejoindre: () => void;
  onPhotoAffichee?: (oui: boolean) => void;
};

/** La prochaine sortie, en grand. */
export default function AfficheSortie({ sortie, moi, largeur, hauteurPhoto, haut, enCours, onOuvrir, onRejoindre, onPhotoAffichee }: Props) {
  const styles = useStyles();
  const etat = etatSortie(sortie, moi);
  const quand = titreAffiche(sortie.debut);
  const rebours = compteARebours(sortie.debut);
  return (
    <View>
      <Pressable
        onPress={onOuvrir}
        accessibilityRole="button"
        accessibilityLabel={`${quand}${rebours ? `, ${rebours.toLowerCase()}` : ''}. ${titreSortie(sortie)}. ${resume(sortie)}. ${places(sortie)}`}
      >
        <PhotoEntete photo={photoDeSortie(sortie)} sport={sortie.sport} largeur={largeur} hauteur={hauteurPhoto} haut={haut} onAffichee={onPhotoAffichee} />
        {rebours && (
          <View style={[styles.rebours, { top: hauteurPhoto - 46 }]}>
            <Texte variante="detailFort" couleur="surAccent" maxFontSizeMultiplier={1.1}>{rebours}</Texte>
          </View>
        )}
        <View style={styles.bandeau}>
          <Texte variante="affiche" couleur="surAccent" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>{quand}</Texte>
          <Texte variante="corpsFort" couleur="surAccent" numberOfLines={2} style={styles.titre}>{titreSortie(sortie)}</Texte>
          <View style={styles.ligne}>
            <Icone nom={infosSport(sortie.sport).icone} taille={20} poids="gras" couleur={MARQUE.blanc} />
            <Texte variante="detail" couleur="surAccentDoux" style={styles.details}>{resume(sortie)}</Texte>
          </View>
          <View style={styles.niveau}><Niveau niveau={sortie.niveau} variante="detail" couleur={styles.niveauCouleur.color} /></View>
        </View>
      </Pressable>
      <View style={styles.pied}>
        <View style={styles.qui}>
          <PileAvatars personnes={sortie.inscrits} taille={32} contour={styles.pied.backgroundColor} />
          <Texte variante="detail" couleur="surAccentDoux" numberOfLines={1}>{places(sortie)}</Texte>
        </View>
        {etat === 'ouverte'
          ? <Bouton titre="Je viens" genre="clair" compact enCours={enCours} onPress={onRejoindre} />
          : <Bouton titre={NOMS_ETATS[etat]} genre="contour" compact icone={etat === 'inscrit' ? 'check' : undefined} />}
      </View>
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  rebours: { position: 'absolute', left: MARGE, height: 32, borderRadius: 16, paddingHorizontal: 13, justifyContent: 'center', backgroundColor: MARQUE.voile },
  bandeau: { backgroundColor: c.accent, paddingHorizontal: MARGE, paddingTop: 14 },
  titre: { marginTop: 6 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 5 },
  details: { flexShrink: 1 },
  niveau: { marginTop: 6, marginLeft: 1 },
  niveauCouleur: { color: c.surAccentDoux },
  pied: {
    // Un pixel de recouvrement : sans lui, un filet peut apparaître entre les deux zones violettes.
    marginTop: -1, backgroundColor: c.accent, paddingHorizontal: MARGE, paddingTop: 13, paddingBottom: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12,
  },
  qui: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
}));
