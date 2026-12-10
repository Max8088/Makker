export const ESPACES = { xs: 4, s: 8, m: 12, l: 16, xl: 20, xxl: 28 } as const;

/** Marge gauche et droite de tous les écrans. */
export const MARGE = ESPACES.xl;

export const RAYONS = { vignette: 14, bouton: 16, carte: 22, rond: 999 } as const;

/** Taille minimale d'une zone à toucher (recommandation Apple). */
export const TOUCHE = 44;
