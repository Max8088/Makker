/** Couleurs de la charte : elles ne changent jamais, quelle que soit l'ambiance. */
export const MARQUE = {
  navy: '#101126',
  violet: '#5246E5',
  lilas: '#A78BFA',
  blanc: '#FFFFFF',
  /** Fond neutre d'un état (« Complet »), lisible en blanc dans toutes les ambiances. */
  ardoise: '#3A3D72',
  /** Posé sur une photo, derrière une icône ou l'heure. */
  voile: 'rgba(16,17,38,0.72)',
  /** Bouton posé sur un bandeau violet. */
  voileLeger: 'rgba(16,17,38,0.28)',
  /** Zone sur une carte : le cercle du point de départ, avant l'inscription. */
  zone: 'rgba(82,70,229,0.22)',
  /** Assombrit la page derrière une feuille. */
  ombre: 'rgba(0,0,0,0.55)',
} as const;

/**
 * Ambiances de l'app, de la plus sombre à la plus claire.
 * - nuit : la direction « L'affiche » telle que validée.
 * - nuitClaire : mêmes couleurs, surfaces éclaircies et textes plus vifs (plein soleil).
 * - jour : fond blanc, la plus lisible dehors.
 */
export type Ambiance = 'nuit' | 'nuitClaire' | 'jour';

/** Le réglage à changer si l'app est trop sombre au soleil. */
export const AMBIANCE_PAR_DEFAUT: Ambiance = 'nuit';

export type Couleurs = {
  /** Vrai si le fond est sombre (sert à la barre d'état de l'iPhone). */
  sombre: boolean;
  fond: string;
  surface: string;
  filet: string;
  texte: string;
  texteDoux: string;
  /** Violet : l'action et les bandeaux. Jamais comme couleur de texte sur le fond sombre. */
  accent: string;
  surAccent: string;
  surAccentDoux: string;
  /** Élément sélectionné (filtre, onglet de page). */
  selection: string;
  surSelection: string;
  /** Barre d'onglets flottante. */
  barre: string;
  barreFilet: string;
  barreActif: string;
  barreTexte: string;
  barreTexteActif: string;
  /** Avatar sans photo. */
  avatar: string;
  surAvatar: string;
};

const ACCENT = { accent: MARQUE.violet, surAccent: '#FFFFFF', surAccentDoux: '#E4E1FD' };

export const COULEURS: Record<Ambiance, Couleurs> = {
  nuit: {
    ...ACCENT,
    sombre: true,
    fond: MARQUE.navy,
    surface: '#1B1D3B',
    filet: '#2C2F58',
    texte: '#FFFFFF',
    texteDoux: '#ABADCB',
    selection: '#FFFFFF',
    surSelection: MARQUE.navy,
    barre: '#22244A',
    barreFilet: '#393C6B',
    barreActif: '#43467A',
    barreTexte: '#C3C5DF',
    barreTexteActif: '#FFFFFF',
    avatar: '#D9DAEA',
    surAvatar: MARQUE.navy,
  },
  nuitClaire: {
    ...ACCENT,
    sombre: true,
    fond: '#1D1F45',
    surface: '#2D3066',
    filet: '#474B8C',
    texte: '#FFFFFF',
    texteDoux: '#DCDEF2',
    selection: '#FFFFFF',
    surSelection: MARQUE.navy,
    barre: '#343775',
    barreFilet: '#5458A0',
    barreActif: '#565AA8',
    barreTexte: '#E6E7F6',
    barreTexteActif: '#FFFFFF',
    avatar: '#E6E7F6',
    surAvatar: MARQUE.navy,
  },
  jour: {
    ...ACCENT,
    sombre: false,
    fond: '#FFFFFF',
    surface: '#EFEFF7',
    filet: '#DADAE8',
    texte: MARQUE.navy,
    texteDoux: '#4E4F68',
    selection: MARQUE.navy,
    surSelection: '#FFFFFF',
    barre: '#FFFFFF',
    barreFilet: '#C9CADC',
    barreActif: '#E6E4FB',
    barreTexte: '#4E4F68',
    barreTexteActif: MARQUE.violet,
    avatar: '#DCDDEC',
    surAvatar: MARQUE.navy,
  },
};
