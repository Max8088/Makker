import type { Sport } from './sorties';

export type Niveau = 'facile' | 'intermediaire' | 'difficile';

/** Une seule échelle, pour les personnes comme pour les sorties. En base, les mots d'origine n'ont pas changé. */
export const NIVEAUX: Record<string, { nom: string; rang: 1 | 2 | 3 }> = {
  facile: { nom: 'Débutant', rang: 1 },
  intermediaire: { nom: 'Intermédiaire', rang: 2 },
  difficile: { nom: 'Confirmé', rang: 3 },
};
export const LISTE_NIVEAUX = Object.keys(NIVEAUX) as Niveau[];

/** Ce que chaque niveau veut dire, en chiffres : le rythme qu'on tient, et sur quelle distance. */
const REPERES: Record<Sport, Record<Niveau, { rythme: string; km: number }>> = {
  route: { facile: { rythme: '20 km/h', km: 30 }, intermediaire: { rythme: '25 km/h', km: 60 }, difficile: { rythme: '30 km/h', km: 100 } },
  vtt: { facile: { rythme: '12 km/h', km: 15 }, intermediaire: { rythme: '15 km/h', km: 25 }, difficile: { rythme: '18 km/h', km: 40 } },
  trail: { facile: { rythme: '8’00/km', km: 8 }, intermediaire: { rythme: '7’00/km', km: 15 }, difficile: { rythme: '6’00/km', km: 25 } },
  running: { facile: { rythme: '6’30/km', km: 5 }, intermediaire: { rythme: '5’30/km', km: 10 }, difficile: { rythme: '4’45/km', km: 15 } },
};

/** « ≈ 25 km/h sur 60 km » */
export function repere(sport: string, niveau: string): string | null {
  const r = REPERES[sport as Sport]?.[niveau as Niveau];
  return r ? `≈ ${r.rythme} sur ${r.km} km`.replace(/ (?=km)/g, ' ') : null;
}
