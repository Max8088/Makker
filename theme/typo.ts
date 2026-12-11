import type { TextStyle } from 'react-native';

/** Space Grotesk pour les titres et les chiffres, Inter pour tout le reste. */
export const POLICES = {
  titre: 'SpaceGrotesk_700Bold',
  texte: 'Inter_400Regular',
  texteMoyen: 'Inter_500Medium',
  texteFort: 'Inter_600SemiBold',
} as const;

export type Variante =
  | 'affiche' | 'ecran' | 'chiffre' | 'titre' | 'sousTitre' | 'heure'
  | 'nom' | 'corps' | 'corpsFort' | 'detail' | 'detailFort' | 'petit' | 'onglet' | 'bouton';

export const TYPO: Record<Variante, TextStyle> = {
  affiche: { fontFamily: POLICES.titre, fontSize: 36, lineHeight: 38, letterSpacing: -1.4 },
  ecran: { fontFamily: POLICES.titre, fontSize: 34, lineHeight: 38, letterSpacing: -1.2 },
  chiffre: { fontFamily: POLICES.titre, fontSize: 36, lineHeight: 40, letterSpacing: -1.1 },
  titre: { fontFamily: POLICES.titre, fontSize: 24, lineHeight: 28, letterSpacing: -0.7 },
  sousTitre: { fontFamily: POLICES.titre, fontSize: 21, lineHeight: 25, letterSpacing: -0.6 },
  heure: { fontFamily: POLICES.titre, fontSize: 17, lineHeight: 21, letterSpacing: -0.5 },
  nom: { fontFamily: POLICES.texteFort, fontSize: 16.5, lineHeight: 20, letterSpacing: -0.2 },
  corps: { fontFamily: POLICES.texte, fontSize: 16, lineHeight: 23 },
  corpsFort: { fontFamily: POLICES.texteFort, fontSize: 17, lineHeight: 22 },
  detail: { fontFamily: POLICES.texteMoyen, fontSize: 14.5, lineHeight: 19 },
  detailFort: { fontFamily: POLICES.texteFort, fontSize: 14.5, lineHeight: 19 },
  petit: { fontFamily: POLICES.texteMoyen, fontSize: 13.5, lineHeight: 17 },
  onglet: { fontFamily: POLICES.texteMoyen, fontSize: 11, lineHeight: 14 },
  bouton: { fontFamily: POLICES.texteFort, fontSize: 17, lineHeight: 22 },
};
