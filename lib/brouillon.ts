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
};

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

export const nouveauBrouillon = (sport: Sport = 'route', niveau = 'intermediaire'): Brouillon => ({
  sport, niveau, lieu: null, jour: null, minutes: 9 * 60, places: 8, genre: 'mixte', titre: '', description: '', rythme: 0, ...DEPART[sport],
});

export const changerSport = (b: Brouillon, sport: Sport): Brouillon =>
  (b.sport === sport ? b : { ...b, sport, ...DEPART[sport] });

const nombre = (t?: string | null) => parseFloat(String(t ?? '').replace(',', '.').match(/\d+(\.\d+)?/)?.[0] ?? '') || 0;

export function brouillonDepuis(s: Sortie): Brouillon {
  const sport = s.sport as Sport;
  const debut = debutSortie(s);
  const [nom, ...reste] = (s.lieu_rencontre || s.lieu || '').split(', ');
  const [, min, sec = '0'] = String(s.allure ?? '').match(/^\s*(\d{1,2})(?:\D+(\d{1,2}))?/) ?? [];
  return {
    sport,
    lieu: s.latitude && s.longitude ? { nom, detail: reste.join(', '), latitude: s.latitude, longitude: s.longitude } : null,
    jour: new Date(debut.getFullYear(), debut.getMonth(), debut.getDate()),
    minutes: debut.getHours() * 60 + debut.getMinutes(),
    niveau: s.niveau || 'intermediaire',
    distance: nombre(s.distance),
    denivele: nombre(s.elevation),
    allure: (estVelo(sport) ? nombre(s.allure) : min ? Number(min) * 60 + Number(sec) : 0) || DEPART[sport].allure,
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

/** Nom proposé : « Footing du soir, Parc de la Tête d'Or ». */
export function titrePropose(b: Brouillon): string {
  const sport = { route: 'Sortie vélo', vtt: 'Sortie VTT', trail: 'Trail', running: b.minutes >= 18 * 60 ? 'Footing du soir' : 'Footing' }[b.sport];
  return b.lieu ? `${sport}, ${b.lieu.nom}` : sport;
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
