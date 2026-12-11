import type { SortieAffichee } from './sorties';

export type Filters = {
  sport: string;
  niveau: string;
  date: string;
  creneau: string;
  distanceMax: number;
  deniveleMax: number;
  placesDisponibles: boolean;
  genre: string;
};

export const defaultFilters: Filters = {
  sport: 'all',
  niveau: 'all',
  date: 'all',
  creneau: 'all',
  distanceMax: 200,
  deniveleMax: 3000,
  placesDisponibles: false,
  genre: 'all',
};

export const nombreFiltres = (f: Filters) => [
  f.sport !== 'all', f.niveau !== 'all', f.date !== 'all', f.creneau !== 'all',
  f.distanceMax < 200, f.deniveleMax < 3000, f.placesDisponibles, f.genre !== 'all',
].filter(Boolean).length;

/** Une sortie réservée aux femmes n'est pas montrée à un homme, et inversement. */
export function visiblePour(s: SortieAffichee, genre: string) {
  if (!s.genre_requis || s.genre_requis === 'mixte' || genre === 'non_precise') return true;
  return genre === (s.genre_requis === 'hommes' ? 'homme' : 'femme');
}

export function correspond(s: SortieAffichee, f: Filters): boolean {
  if (f.sport !== 'all' && s.sport !== f.sport) return false;
  if (f.niveau !== 'all' && s.niveau !== f.niveau) return false;
  if (f.genre !== 'all' && s.genre_requis !== f.genre) return false;
  if (f.distanceMax < 200 && parseFloat(s.distance) > f.distanceMax) return false;
  if (f.deniveleMax < 3000 && parseFloat(s.elevation) > f.deniveleMax) return false;
  if (f.placesDisponibles && s.participants_max && s.inscrits.length >= s.participants_max) return false;

  const heure = s.debut.getHours();
  const weekend = s.debut.getDay() === 0 || s.debut.getDay() === 6;
  if (f.creneau === 'matin' && (heure < 6 || heure >= 12)) return false;
  if (f.creneau === 'aprem' && (heure < 12 || heure >= 18)) return false;
  if (f.creneau === 'soir' && (heure < 18 || heure >= 23)) return false;
  if (f.creneau === 'weekend' && !weekend) return false;

  if (f.date !== 'all') {
    const auj = new Date(); auj.setHours(0, 0, 0, 0);
    const jour = new Date(s.debut); jour.setHours(0, 0, 0, 0);
    const jours = Math.round((jour.getTime() - auj.getTime()) / 86400000);
    if (f.date === 'today' && jours !== 0) return false;
    if (f.date === 'week' && jours > 7) return false;
    if (f.date === 'weekend' && (!weekend || jours > 14)) return false;
  }
  return true;
}
