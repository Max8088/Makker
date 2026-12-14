import { supabase } from './supabase';
import type { NomIcone } from '../theme/icones';

export type Sport = 'route' | 'vtt' | 'trail' | 'running';

export type Sortie = {
  id: string; titre: string; sport: string; distance: string;
  elevation: string; allure: string; lieu: string; lieu_rencontre: string;
  date_sortie: string; heure: string; participants_max: number;
  niveau: string; description: string; createur_id: string;
  latitude?: number; longitude?: number;
  genre_requis?: string;
  /** La série dont cette date fait partie (« Chaque semaine »), ou null. */
  serie_id?: string | null;
};

export type Personne = { id: string; prenom: string; avatar_url?: string | null };

/** Une sortie avec sa date de départ et les gens qui y vont, l'organisateur en premier. */
export type SortieAffichee = Sortie & { debut: Date; inscrits: Personne[] };

// ─── Sports et niveaux ────────────────────────────────────────────────────────

export const SPORTS: Record<Sport, { nom: string; nomLong: string; /** Dans une phrase : « Ton niveau en … ». */ enSport: string; icone: NomIcone }> = {
  route: { nom: 'Route', nomLong: 'Vélo de route', enSport: 'vélo de route', icone: 'bicycle' },
  vtt: { nom: 'VTT', nomLong: 'VTT', enSport: 'VTT', icone: 'mountains' },
  trail: { nom: 'Trail', nomLong: 'Trail', enSport: 'trail', icone: 'person-simple-hike' },
  running: { nom: 'Running', nomLong: 'Running', enSport: 'running', icone: 'person-simple-run' },
};
export const LISTE_SPORTS = Object.keys(SPORTS) as Sport[];

export const infosSport = (sport: string) => SPORTS[sport as Sport] ?? SPORTS.running;

export { NIVEAUX } from './niveaux';

// ─── Dates ────────────────────────────────────────────────────────────────────

const JOURS = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'];
const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const MOIS_COURTS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

/** Date et heure de départ. En base, `date_sortie` est au format JJ/MM/AAAA et `heure` au format HH:MM. */
export function debutSortie(s: Pick<Sortie, 'date_sortie' | 'heure'>): Date {
  const [j, m, a] = (s.date_sortie || '').split('/').map(Number);
  const [h, min] = (s.heure || '').split(':').map(Number);
  if (j && m && a) return new Date(a, m - 1, j, h || 0, min || 0);
  return new Date(s.date_sortie);
}

const minuit = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const joursAvant = (d: Date) => Math.round((minuit(d).getTime() - minuit(new Date()).getTime()) / 86400000);

/** « 9 h », « 9 h 30 » (avec des espaces insécables). */
export const heureCourte = (d: Date) =>
  `${d.getHours()} h${d.getMinutes() ? ` ${String(d.getMinutes()).padStart(2, '0')}` : ''}`;

/** Titre de groupe dans la liste : « Aujourd'hui », « Demain », « Dimanche 13 », « Samedi 2 janvier ». */
export function titreJour(d: Date): string {
  const n = joursAvant(d);
  if (n === 0) return 'Aujourd’hui';
  if (n === 1) return 'Demain';
  const auj = new Date();
  const memeMois = d.getMonth() === auj.getMonth() && d.getFullYear() === auj.getFullYear();
  return `${JOURS[d.getDay()]} ${d.getDate()}${memeMois ? '' : ` ${MOIS[d.getMonth()]}`}`;
}

/** « Dans 5 jours », à partir de 2 jours : « Aujourd'hui » et « Demain » sont déjà dans le titre. */
export function compteARebours(d: Date): string | null {
  const n = joursAvant(d);
  return n >= 2 ? `Dans ${n} jours` : null;
}

/** « Dim. 13 », « Sam. 2 janv. » */
export function jourCourt(d: Date): string {
  const n = joursAvant(d);
  if (n === 0) return 'Aujourd’hui';
  if (n === 1) return 'Demain';
  const auj = new Date();
  const memeMois = d.getMonth() === auj.getMonth() && d.getFullYear() === auj.getFullYear();
  return `${JOURS[d.getDay()].slice(0, 3)}.\u00a0${d.getDate()}${memeMois ? '' : `\u00a0${MOIS_COURTS[d.getMonth()]}`}`;
}

/** Titre d'affiche : « Dimanche, 9 h » dans la semaine, « Dim. 20 déc., 9 h » au-delà. */
export function titreAffiche(d: Date): string {
  const n = joursAvant(d);
  const jour = n === 0 ? 'Aujourd’hui' : n === 1 ? 'Demain' : n < 7 ? JOURS[d.getDay()]
    : `${JOURS[d.getDay()].slice(0, 3)}. ${d.getDate()} ${MOIS_COURTS[d.getMonth()]}`;
  return `${jour}, ${heureCourte(d)}`;
}

/** « Dimanche 13 décembre, 9 h » */
export const dateComplete = (d: Date) =>
  `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}, ${heureCourte(d)}`;

// ─── Textes ───────────────────────────────────────────────────────────────────

const estVelo = (sport: string) => sport === 'route' || sport === 'vtt';
const majuscule = (t: string) => (t ? t.charAt(0).toUpperCase() + t.slice(1) : t);

/** Retire le sport répété au début du titre (« VTT - Balade à Miribel ») et remplace les tirets par des virgules. */
export const titreSortie = (s: Pick<Sortie, 'titre'>) =>
  majuscule((s.titre || '').trim().replace(/^(route|vtt|trail|running)\s*[-–:]\s*/i, '')).replace(/\s+[-–]\s+/g, ', ').replace(/'/g, '’') || 'Sortie';

export type Chiffre = { valeur: string; unite: string; nom: string };

/** Distance, dénivelé, vitesse ou allure. Ce qui n'est pas renseigné est omis. */
export function chiffres(s: Sortie): Chiffre[] {
  const nombre = (t?: string) => (String(t ?? '').match(/\d+(?:[.,]\d+)?/)?.[0] ?? '').replace('.', ',');
  const l: Chiffre[] = [];
  const km = nombre(s.distance);
  const m = nombre(s.elevation);
  if (km && km !== '0') l.push({ valeur: km, unite: 'km', nom: 'km' });
  if (m && m !== '0') l.push({ valeur: m.replace(/\B(?=(\d{3})+$)/, '\u202f'), unite: 'm', nom: 'm de dénivelé' });
  if (estVelo(s.sport)) {
    const v = nombre(s.allure);
    if (v && v !== '0') l.push({ valeur: v, unite: 'km/h', nom: 'km/h' });
  } else {
    // L'allure est saisie de plusieurs façons (6"45, 6:45, 6'45) : on l'écrit toujours 6’45.
    const [, min, sec = '00'] = String(s.allure ?? '').match(/^\s*(\d{1,2})(?:\D+(\d{1,2}))?/) ?? [];
    if (min) l.push({ valeur: `${min}’${sec.padStart(2, '0')}`, unite: '/km', nom: 'par km' });
  }
  return l;
}

/** « 33 km · 600 m · 24 km/h » */
export const resume = (s: Sortie) =>
  chiffres(s).map(c => `${c.valeur}${c.unite === '/km' ? '' : ' '}${c.unite}`).join(' · ');

/** « 4 sur 8 » */
export const places = (s: SortieAffichee) =>
  s.participants_max ? `${s.inscrits.length} sur ${s.participants_max}` : `${s.inscrits.length} inscrit${s.inscrits.length > 1 ? 's' : ''}`;

// ─── État d'une sortie, vu par la personne connectée ──────────────────────────

export type Etat = 'ouverte' | 'inscrit' | 'organise' | 'complet';

export const NOMS_ETATS: Record<Exclude<Etat, 'ouverte'>, string> = {
  inscrit: 'Tu y vas', organise: 'Tu organises', complet: 'Complet',
};

export function etatSortie(s: SortieAffichee, moi: string | null): Etat {
  if (moi && s.createur_id === moi) return 'organise';
  if (moi && s.inscrits.some(p => p.id === moi)) return 'inscrit';
  if (s.participants_max && s.inscrits.length >= s.participants_max) return 'complet';
  return 'ouverte';
}

// ─── Lecture et inscription ───────────────────────────────────────────────────

/** Ajoute à chaque sortie les gens qui y vont. L'organisateur compte dans les places. */
export async function ajouterInscrits(sorties: Sortie[]): Promise<SortieAffichee[]> {
  if (sorties.length === 0) return [];
  const { data: parts, error: e1 } = await supabase
    .from('participations').select('sortie_id, user_id').in('sortie_id', sorties.map(s => s.id));
  if (e1) throw e1;
  const ids = [...new Set([...(parts ?? []).map(p => p.user_id), ...sorties.map(s => s.createur_id)])].filter(Boolean);
  const { data: profils, error: e2 } = await supabase.from('profiles').select('id, prenom, avatar_url').in('id', ids);
  if (e2) throw e2;
  const parId = new Map((profils ?? []).map(p => [p.id, p as Personne]));
  return sorties.map(s => {
    const qui = [...new Set([s.createur_id, ...(parts ?? []).filter(p => p.sortie_id === s.id).map(p => p.user_id)])];
    return { ...s, debut: debutSortie(s), inscrits: qui.map(id => parId.get(id)).filter((p): p is Personne => !!p) };
  });
}

/** Une sortie reste « à venir » jusqu'à deux heures après son départ. */
export const estAVenir = (s: Pick<Sortie, 'date_sortie' | 'heure'>) => debutSortie(s).getTime() > Date.now() - 2 * 3600 * 1000;

/**
 * Une sortie passée que cette personne a vraiment faite : elle y était, et au moins une autre personne aussi.
 * Une sortie organisée seul, sans aucun inscrit (comme les sorties de test), ne compte pas.
 */
export const sortieFaite = (s: SortieAffichee, qui: string) =>
  !estAVenir(s) && s.inscrits.some(p => p.id === qui) && s.inscrits.some(p => p.id !== qui);

/** Toutes les sorties d'une personne, passées et à venir : celles qu'elle organise et celles qu'elle a rejointes. */
export async function sortiesDe(qui: string): Promise<Sortie[]> {
  const [creees, parts] = await Promise.all([
    supabase.from('sorties').select('*').eq('createur_id', qui),
    supabase.from('participations').select('sortie_id').eq('user_id', qui),
  ]);
  if (creees.error) throw creees.error;
  if (parts.error) throw parts.error;
  const deja = new Set((creees.data ?? []).map(s => s.id));
  const ids = [...new Set((parts.data ?? []).map(p => p.sortie_id))].filter(id => !deja.has(id));
  if (ids.length === 0) return (creees.data ?? []) as Sortie[];
  const rejointes = await supabase.from('sorties').select('*').in('id', ids);
  if (rejointes.error) throw rejointes.error;
  return [...(creees.data ?? []), ...(rejointes.data ?? [])] as Sortie[];
}

/** Les sorties à venir, de la plus proche à la plus lointaine, sans celles des personnes bloquées. */
export async function chargerSorties(): Promise<SortieAffichee[]> {
  // La base ne donne à chacun que ses propres blocages.
  const [{ data, error }, blocages] = await Promise.all([
    supabase.from('sorties').select('*'),
    supabase.from('blocked_users').select('blocked_id'),
  ]);
  if (error) throw error;
  const bloques = new Set((blocages.data ?? []).map(b => b.blocked_id));
  const aVenir = ((data ?? []) as Sortie[]).filter(s => estAVenir(s) && !bloques.has(s.createur_id));
  return (await ajouterInscrits(aVenir)).sort((a, b) => a.debut.getTime() - b.debut.getTime());
}

export async function rejoindre(sortieId: string, moi: string) {
  const { error } = await supabase.from('participations').insert({ sortie_id: sortieId, user_id: moi });
  if (error) throw error;
}

export async function seRetirer(sortieId: string, moi: string) {
  const { error } = await supabase.from('participations').delete().eq('sortie_id', sortieId).eq('user_id', moi);
  if (error) throw error;
}

/** Interrompt une attente trop longue : sans ça, un réseau absent laisse l'écran en chargement. */
export function avecDelai<T>(promesse: Promise<T>, ms = 8000): Promise<T> {
  let minuterie: ReturnType<typeof setTimeout>;
  const delai = new Promise<never>((_, refuse) => { minuterie = setTimeout(() => refuse(new Error('Délai dépassé')), ms); });
  return Promise.race([promesse, delai]).finally(() => clearTimeout(minuterie));
}
