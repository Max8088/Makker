import { SUPABASE_URL } from './supabase';
import type { Sortie, Sport } from './sorties';

/**
 * Banque de photos Makker : déjà en noir et blanc, deux tailles par photo (`nom.jpg` et `nom-mini.jpg`).
 * Le dépôt est public, les photos n'y sont donc pas : elles sont dans le stockage Supabase.
 * Pendant les essais, `EXPO_PUBLIC_PHOTOS_URL` permet de les servir depuis l'ordinateur.
 */
const ADRESSE = process.env.EXPO_PUBLIC_PHOTOS_URL ?? `${SUPABASE_URL}/storage/v1/object/public/banque-photos`;

export type Photo = {
  nom: string;
  /** Largeur divisée par hauteur. */
  ratio: number;
  /** Point à garder au centre du cadre, de 0 à 1. */
  x: number;
  y: number;
  /** Agrandissement en grand format, pour dégager le sujet (1 si absent). */
  zoom?: number;
  /** Agrandissement dans les vignettes. */
  zoomMini: number;
  /** Vrai si le haut de la photo est clair et calme : l'heure s'y lit en navy, la photo monte jusqu'en haut. */
  hautClair?: boolean;
  sports: Sport[];
  /** Si présent, la photo n'est choisie que pour ces lieux. */
  lieux?: RegExp;
};

const QUAIS = /sa[oô]ne|rh[oô]ne|quai|berges|confluence|gerland/i;
const FOURVIERE = /fourvi[eè]re|hauteurs|vieux.?lyon/i;

const BANQUE: Photo[] = [
  { nom: 'route-1', ratio: 0.667, x: 0.5, y: 0.36, zoomMini: 1.6, hautClair: true, sports: ['route'] },
  { nom: 'saone-1', ratio: 1.333, x: 0.5, y: 0.6, zoomMini: 1.3, hautClair: true, sports: ['route'], lieux: QUAIS },
  { nom: 'vtt-1', ratio: 1.5, x: 0.67, y: 0.36, zoom: 1.3, zoomMini: 1.2, sports: ['vtt'] },
  { nom: 'trail-1', ratio: 1.6, x: 0.49, y: 0.5, zoomMini: 1.5, sports: ['trail'] },
  { nom: 'trail-2', ratio: 1.498, x: 0.66, y: 0.52, zoomMini: 1.6, hautClair: true, sports: ['trail'] },
  { nom: 'running-1', ratio: 0.667, x: 0.55, y: 0.45, zoomMini: 1.2, hautClair: true, sports: ['running'] },
  { nom: 'running-2', ratio: 1.333, x: 0.35, y: 0.65, zoomMini: 1.3, sports: ['running'], lieux: QUAIS },
  { nom: 'fourviere-1', ratio: 1.5, x: 0.62, y: 0.34, zoomMini: 1.4, hautClair: true, sports: ['trail', 'running'], lieux: FOURVIERE },
];

/** Photo de l'écran vide. */
export const PHOTO_ACCUEIL = BANQUE[1];

export const adressePhoto = (p: Photo, mini = false) => `${ADRESSE}/${p.nom}${mini ? '-mini' : ''}.jpg`;

const graine = (id: string) => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);

/** Choisit la photo selon le sport et le lieu. Une même sortie garde toujours la même photo. */
export function photoDeSortie(s: Pick<Sortie, 'id' | 'sport' | 'titre' | 'lieu' | 'lieu_rencontre'>): Photo | null {
  const duSport = BANQUE.filter(p => p.sports.includes(s.sport as Sport));
  const texte = `${s.titre} ${s.lieu} ${s.lieu_rencontre}`;
  const duLieu = duSport.filter(p => p.lieux?.test(texte));
  const choix = duLieu.length ? duLieu : duSport.filter(p => !p.lieux);
  if (choix.length === 0) return null;
  return choix[graine(s.id) % choix.length];
}

/** La photo qui représente un sport. */
export const photoDeSport = (sport: Sport) => BANQUE.find(p => p.sports.includes(sport) && !p.lieux) ?? BANQUE[0];

/** Photo en tête d'un profil, selon le sport. Une même personne garde toujours la même. */
export function photoDeProfil(p: { id: string; sport_principal: string | null }): Photo {
  const duSport = BANQUE.filter(x => x.sports.includes(p.sport_principal as Sport));
  const choix = duSport.length ? duSport : BANQUE;
  return choix[graine(p.id) % choix.length];
}
