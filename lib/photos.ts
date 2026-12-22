import { SUPABASE_URL } from './supabase';
import { BANQUE } from './banque';
import type { Sortie, Sport } from './sorties';

/**
 * Banque de photos Makker : déjà en noir et blanc, deux tailles par photo (`nom.jpg` et `nom-mini.jpg`).
 * Règle : on ne montre que des gens qui font du sport ensemble, au moins deux.
 * Le dépôt est public, les photos n'y sont donc pas : elles sont dans le stockage Supabase. La liste est dans
 * `lib/banque.ts`, fabriquée par `scripts/photos.py` (qui explique aussi comment ajouter une photo).
 * Pendant les essais, `EXPO_PUBLIC_PHOTOS_URL` permet de les servir depuis l'ordinateur.
 */
const ADRESSE = process.env.EXPO_PUBLIC_PHOTOS_URL ?? `${SUPABASE_URL}/storage/v1/object/public/banque-photos`;

export type Photo = {
  nom: string;
  sport: Sport;
  /** Largeur divisée par hauteur. */
  ratio: number;
  /** Point à garder au centre du cadre, de 0 à 1. */
  x: number;
  y: number;
  /** Agrandissement en grand format, pour dégager le sujet (1 si absent). */
  zoom?: number;
  /** Agrandissement dans les vignettes. */
  zoomMini: number;
  /** Lumière de fin de journée, ou photo prise de nuit. Absent : une photo de jour. */
  moment?: 'soir' | 'nuit';
};

/** À partir de cette heure, une sortie prend une photo de fin de journée. */
const HEURE_DU_SOIR = 17;

const photo = (nom: string) => BANQUE.find(p => p.nom === nom) ?? BANQUE[0];
const duSport = (sport: string | null) => BANQUE.filter(p => p.sport === sport);

/** Photo de l'écran vide : un petit groupe sur une route dans la brume, avec beaucoup de ciel. */
export const PHOTO_ACCUEIL = photo('route-3');

export const adressePhoto = (p: Photo, mini = false) => `${ADRESSE}/${p.nom}${mini ? '-mini' : ''}.jpg`;

const graine = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/**
 * Choisit la photo selon le sport, puis selon l'heure : le soir, une photo de fin de journée ou de nuit dès que le
 * sport en a au moins deux. Une même sortie garde toujours la même photo.
 */
export function photoDeSortie(s: Pick<Sortie, 'id' | 'sport' | 'heure'>): Photo | null {
  const toutes = duSport(s.sport);
  const heure = parseInt(s.heure, 10);
  const soir = toutes.filter(p => p.moment);
  const choix = (heure >= HEURE_DU_SOIR || heure < 6) && soir.length >= 2 ? soir : toutes.filter(p => p.moment !== 'nuit');
  return choix.length ? choix[graine(s.id) % choix.length] : null;
}

/** La photo qui représente un sport : la première de la banque. */
export const photoDeSport = (sport: Sport) => duSport(sport)[0] ?? BANQUE[0];

/** Photo en tête d'un profil, selon le sport. Une même personne garde toujours la même. */
export function photoDeProfil(p: { id: string; sport_principal: string | null }): Photo {
  const choix = duSport(p.sport_principal);
  const liste = choix.length ? choix : BANQUE;
  return liste[graine(p.id) % liste.length];
}
