import React from 'react';
import { Image, View } from 'react-native';
import { lienSortie } from '../lib/partage';
import { photoDeSortie } from '../lib/photos';
import { NIVEAUX, heureCourte, resume, titreAffiche, titreSortie, type SortieAffichee } from '../lib/sorties';
import { COULEURS, MARQUE, POLICES } from '../theme';
import CodeQR from './CodeQR';
import PhotoCadree from './PhotoCadree';
import Texte from './ui/Texte';

const SUR_VIOLET = COULEURS.nuit.surAccentDoux;

/**
 * L'affiche d'une sortie, au format story (9:16).
 * Toutes les tailles sont proportionnelles à `largeur` : elle est identique à l'écran et en image.
 */
export default function AfficheStory({ sortie, largeur }: { sortie: SortieAffichee; largeur: number }) {
  const u = largeur / 283;
  const hauteur = Math.round((largeur * 16) / 9);
  const heure = heureCourte(sortie.debut);
  const jour = titreAffiche(sortie.debut).replace(`, ${heure}`, '');
  const niveau = NIVEAUX[sortie.niveau]?.nom;
  const lieu = sortie.lieu_rencontre || sortie.lieu;
  const police = (famille: string, taille: number, interligne: number, couleur: string = MARQUE.blanc) => ({
    fontFamily: famille, fontSize: taille * u, lineHeight: interligne * u, color: couleur, letterSpacing: famille === POLICES.titre ? taille * u * -0.04 : 0,
  });

  return (
    <View
      style={{ width: largeur, height: hauteur, backgroundColor: MARQUE.violet, overflow: 'hidden' }}
      accessible accessibilityLabel={`Affiche : ${titreSortie(sortie)}, ${jour}, ${heure}. ${resume(sortie)}${niveau ? `, niveau ${niveau.toLowerCase()}` : ''}. ${lieu}`}
    >
      <PhotoCadree photo={photoDeSortie(sortie)} sport={sortie.sport} largeur={largeur} hauteur={Math.round(hauteur * 0.46)} />
      <View style={{ flex: 1, paddingHorizontal: 20 * u, paddingTop: 15 * u, paddingBottom: 18 * u }}>
        <Texte maxFontSizeMultiplier={1} numberOfLines={2} adjustsFontSizeToFit style={police(POLICES.titre, 37, 37)}>{jour},{'\n'}{heure}</Texte>
        <Texte maxFontSizeMultiplier={1} numberOfLines={2} style={[police(POLICES.texteFort, 16.5, 20), { marginTop: 7 * u }]}>{titreSortie(sortie)}</Texte>
        <Texte maxFontSizeMultiplier={1} numberOfLines={1} adjustsFontSizeToFit style={[police(POLICES.texteMoyen, 14, 18, SUR_VIOLET), { marginTop: 3 * u }]}>{resume(sortie)}</Texte>
        <View style={{ flex: 1, flexDirection: 'row', alignItems: 'flex-end', gap: 12 * u }}>
          <View style={{ flex: 1, alignSelf: 'stretch', justifyContent: 'space-between' }}>
            <View style={{ marginTop: 3 * u, gap: 3 * u }}>
              {niveau && <Texte maxFontSizeMultiplier={1} numberOfLines={1} style={police(POLICES.texteMoyen, 14, 18, SUR_VIOLET)}>Niveau {niveau.toLowerCase()}</Texte>}
              <Texte maxFontSizeMultiplier={1} numberOfLines={2} style={police(POLICES.texteMoyen, 14, 18, SUR_VIOLET)}>{lieu}</Texte>
            </View>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 * u }}>
              <Image source={require('../assets/logo_makker.png')} style={{ width: 24 * u, height: 24 * u }} />
              <Texte maxFontSizeMultiplier={1} style={police(POLICES.titre, 18, 22)}>Makker</Texte>
            </View>
          </View>
          <View style={{ alignItems: 'center', gap: 5 * u }}>
            <Texte maxFontSizeMultiplier={1} style={police(POLICES.texteFort, 13, 16)}>Tu viens ?</Texte>
            <CodeQR texte={lienSortie(sortie)} taille={82 * u} />
          </View>
        </View>
      </View>
    </View>
  );
}
