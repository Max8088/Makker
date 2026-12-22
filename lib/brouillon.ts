import { texteLieu, type Lieu } from './lieux';
import type { Rythme } from './series';
import { debutSortie, type Sortie, type Sport } from './sorties';

/** Une sortie en cours de création ou de modification. */
export type Brouillon = {
  sport: Sport;
  lieu: Lieu | null;
  jour: Date | null;
  /** Heure de départ, en minutes depuis minuit. */
  minutes: number;
  niveau: string;
  distance: number;
  denivele: number;
  /** Vitesse en km/h (vélo) ou allure en secondes par km (course). */
  allure: number;
  places: number;
  genre: string;
  /** Vide tant que l'organisateur n'a pas choisi de nom : on en propose un. */
  titre: string;
  description: string;
  /** Seulement à la création : une seule fois, chaque semaine ou toutes les 2 semaines. */
  rythme: Rythme;
  /** Durée prévue, en minutes. Pas enregistrée : elle se déduit de la distance et de l'allure. */
  duree: number;
  /** Les deux dernières valeurs réglées à la main parmi distance, durée et allure. La troisième se calcule. */
  regles: [Lie, Lie];
};

/** Distance, durée et allure sont liées : il suffit d'en régler deux. */
export type Lie = 'distance' | 'duree' | 'allure';
const LIEES: Lie[] = ['distance', 'duree', 'allure'];

export const estVelo = (s: Sport) => s === 'route' || s === 'vtt';

/** Valeurs de départ raisonnables pour chaque sport : il n'y a souvent qu'à les ajuster. */
const DEPART: Record<Sport, Pick<Brouillon, 'distance' | 'denivele' | 'allure'>> = {
  route: { distance: 40, denivele: 400, allure: 24 },
  vtt: { distance: 25, denivele: 400, allure: 15 },
  trail: { distance: 12, denivele: 300, allure: 420 },
  running: { distance: 8, denivele: 0, allure: 360 },
};

export const PAS: Record<Sport, { distance: number; allure: number; allureMin: number; allureMax: number }> = {
  route: { distance: 5, allure: 1, allureMin: 10, allureMax: 45 },
  vtt: { distance: 5, allure: 1, allureMin: 6, allureMax: 35 },
  trail: { distance: 1, allure: 15, allureMin: 180, allureMax: 900 },
  running: { distance: 1, allure: 15, allureMin: 180, allureMax: 600 },
};

export const DUREE = { pas: 15, min: 10, max: 24 * 60 };

const borne = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** Durée en minutes, arrondie à 5 minutes, pour une distance (km) et une vitesse (km/h) ou une allure (s/km). */
export function dureeDe(sport: Sport, distance: number, allure: number): number {
  const brute = estVelo(sport) ? (distance / allure) * 60 : (distance * allure) / 60;
  return borne(Math.round(brute / 5) * 5, DUREE.min, DUREE.max);
}

/** Les valeurs de départ d'un sport, avec la durée qui va avec. */
const valeursDe = (sport: Sport) => ({
  ...DEPART[sport], duree: dureeDe(sport, DEPART[sport].distance, DEPART[sport].allure), regles: ['distance', 'allure'] as [Lie, Lie],
});

export const nouveauBrouillon = (sport: Sport = 'route', niveau = 'intermediaire'): Brouillon => ({
  sport, niveau, lieu: null, jour: null, minutes: 9 * 60, places: 8, genre: 'mixte', titre: '', description: '', rythme: 0, ...valeursDe(sport),
});

export const changerSport = (b: Brouillon, sport: Sport): Brouillon =>
  (b.sport === sport ? b : { ...b, sport, ...valeursDe(sport) });

/** La valeur qui se calcule toute seule : celle qu'on a réglée le moins récemment. */
export const calculee = (b: Pick<Brouillon, 'regles'>): Lie => LIEES.find(x => !b.regles.includes(x))!;

/** Règle une des trois valeurs liées, et recalcule la troisième. */
export function regler(b: Brouillon, cle: Lie, valeur: number): Brouillon {
  const regles: [Lie, Lie] = [cle, b.regles.find(x => x !== cle)!];
  const x: Brouillon = { ...b, [cle]: valeur, regles };
  const velo = estVelo(b.sport);
  const p = PAS[b.sport];
  const cible = calculee(x);
  if (cible === 'duree') x.duree = dureeDe(b.sport, x.distance, x.allure);
  if (cible === 'distance') x.distance = borne(Math.round(velo ? (x.allure * x.duree) / 60 : (x.duree * 60) / x.allure), 1, 400);
  if (cible === 'allure') {
    const brute = velo ? x.distance / (x.duree / 60) : (x.duree * 60) / x.distance;
    x.allure = borne(velo ? Math.round(brute) : Math.round(brute / 5) * 5, p.allureMin, p.allureMax);
  }
  return x;
}

/** « 1 h 45 », « 50 min » */
export const texteDuree = (minutes: number) =>
  (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h${minutes % 60 ? ` ${deux(minutes % 60)}` : ''}`);

const nombre = (t?: string | null) => parseFloat(String(t ?? '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0] ?? '') || 0;

export function brouillonDepuis(s: Sortie): Brouillon {
  const sport = s.sport as Sport;
  const debut = debutSortie(s);
  const [nom, ...reste] = (s.lieu_rencontre || s.lieu || '').split(', ');
  const [, min, sec = '0'] = String(s.allure ?? '').match(/^\s*(\d{1,2})(?:\D+(\d{1,2}))?/) ?? [];
  const distance = nombre(s.distance);
  const allure = (estVelo(sport) ? nombre(s.allure) : min ? Number(min) * 60 + Number(sec) : 0) || DEPART[sport].allure;
  return {
    sport,
    lieu: s.latitude && s.longitude ? { nom, detail: reste.join(', '), latitude: s.latitude, longitude: s.longitude } : null,
    jour: new Date(debut.getFullYear(), debut.getMonth(), debut.getDate()),
    minutes: debut.getHours() * 60 + debut.getMinutes(),
    niveau: s.niveau || 'intermediaire',
    distance,
    denivele: nombre(s.elevation),
    allure,
    duree: dureeDe(sport, distance || 1, allure),
    regles: ['distance', 'allure'],
    places: s.participants_max || 8,
    genre: s.genre_requis || 'mixte',
    titre: s.titre,
    description: s.description ?? '',
    rythme: 0,
  };
}

const deux = (n: number) => String(n).padStart(2, '0');

export const texteHeure = (minutes: number) => `${Math.floor(minutes / 60)} h ${deux(minutes % 60)}`;

export const texteAllure = (b: Pick<Brouillon, 'sport' | 'allure'>) =>
  (estVelo(b.sport) ? `${b.allure} km/h` : `${Math.floor(b.allure / 60)}’${deux(b.allure % 60)}/km`);

/**
 * Nom proposé : « Footing du soir, Villeurbanne ». La commune plutôt que le point de départ : le nom est visible
 * de tous, alors que le point exact est réservé aux inscrits.
 */
export function titrePropose(b: Brouillon): string {
  const sport = { route: 'Sortie vélo', vtt: 'Sortie VTT', trail: 'Trail', running: b.minutes >= 18 * 60 ? 'Footing du soir' : 'Footing' }[b.sport];
  const ou = b.lieu?.detail || b.lieu?.nom;
  return ou ? `${sport}, ${ou}` : sport;
}

export function depart(b: Brouillon): Date | null {
  if (!b.jour) return null;
  const d = new Date(b.jour);
  d.setHours(Math.floor(b.minutes / 60), b.minutes % 60, 0, 0);
  return d;
}

/** Ce qui empêche de passer à l'étape suivante, ou null si tout est bon. */
export function ceQuiManque(b: Brouillon, etape: number): string | null {
  if (etape === 0 && !b.lieu) return 'Choisis un point de départ dans la liste.';
  if (etape === 1 && !b.jour) return 'Choisis un jour.';
  if (etape === 1 && (depart(b)?.getTime() ?? 0) < Date.now()) return 'Cette heure est déjà passée.';
  if (etape === 2 && b.distance <= 0) return 'Indique une distance.';
  return null;
}

/** La ligne à enregistrer en base, avec ses formats particuliers (date JJ/MM/AAAA, allure 6"00). */
export function ligneEnBase(b: Brouillon) {
  const d = depart(b)!;
  const lieu = texteLieu(b.lieu!);
  return {
    titre: b.titre.trim() || titrePropose(b),
    sport: b.sport,
    distance: String(b.distance),
    elevation: b.denivele > 0 ? String(b.denivele) : '',
    allure: estVelo(b.sport) ? String(b.allure) : `${Math.floor(b.allure / 60)}"${deux(b.allure % 60)}`,
    niveau: b.niveau,
    lieu,
    lieu_rencontre: lieu,
    latitude: b.lieu!.latitude,
    longitude: b.lieu!.longitude,
    date_sortie: `${deux(d.getDate())}/${deux(d.getMonth() + 1)}/${d.getFullYear()}`,
    heure: `${deux(d.getHours())}:${deux(d.getMinutes())}`,
    participants_max: b.places,
    genre_requis: b.genre,
    description: b.description.trim(),
  };
}
