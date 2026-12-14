import { chargerRdvs } from './rdv';
import { supabase } from './supabase';

export type Lieu = {
  /** « Gare de Vaise » */
  nom: string;
  /** « Lyon 9e » */
  detail: string;
  latitude: number;
  longitude: number;
};

/** Le lieu tel qu'il est enregistré avec la sortie : « Gare de Vaise, Lyon ». */
export const texteLieu = (l: Lieu) => (l.detail && !l.nom.includes(l.detail) ? `${l.nom}, ${l.detail}` : l.nom);

// Les résultats proches de Lyon passent en premier.
const LYON = { lat: 45.758, lon: 4.835 };

const requete = async (url: string, params: Record<string, string>, signal: AbortSignal) => {
  const q = Object.entries(params).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&');
  const r = await fetch(`${url}?${q}`, { signal });
  if (!r.ok) throw new Error(`Recherche de lieu : ${r.status}`);
  return (await r.json()).features ?? [];
};

/** Une adresse (« 12 rue Mercière ») : service d'adresses de l'État. */
async function adresses(texte: string, signal: AbortSignal): Promise<Lieu[]> {
  const l = await requete('https://data.geopf.fr/geocodage/search', { q: texte, index: 'address', limit: '5', autocomplete: '1', lat: String(LYON.lat), lon: String(LYON.lon) }, signal);
  return l.map((f: any) => ({ nom: f.properties.name, detail: f.properties.city ?? '', longitude: f.geometry.coordinates[0], latitude: f.geometry.coordinates[1] }));
}

/** Un lieu (gare, parc, basilique…) : Photon, la recherche d'OpenStreetMap faite pour la saisie au fil de l'eau. */
async function endroits(texte: string, signal: AbortSignal): Promise<Lieu[]> {
  const l = await requete('https://photon.komoot.io/api/', { q: texte, limit: '12', lang: 'fr', lat: String(LYON.lat), lon: String(LYON.lon) }, signal);
  return l
    .filter((f: any) => f.properties.countrycode === 'FR')
    .map((f: any) => {
      const p = f.properties;
      const nom = p.name ?? [p.housenumber, p.street].filter(Boolean).join(' ');
      const ville = p.city ?? p.county ?? '';
      const arrondissement = /^(\d+er?e?) Arrondissement$/.exec(p.district ?? '')?.[1];
      return { nom, detail: ville === 'Lyon' && arrondissement ? `Lyon ${arrondissement}` : ville, longitude: f.geometry.coordinates[0], latitude: f.geometry.coordinates[1] };
    })
    .filter((x: Lieu) => x.nom);
}

export async function chercherLieux(texte: string, signal: AbortSignal): Promise<Lieu[]> {
  const t = texte.trim();
  const trouves = /^\d/.test(t) ? await adresses(t, signal) : await endroits(t, signal);
  const vus = new Set<string>();
  return trouves.filter(l => {
    const cle = texteLieu(l).toLowerCase();
    return !vus.has(cle) && vus.add(cle);
  }).slice(0, 5);
}

/** Les derniers points de départ choisis par cette personne, pour repartir du même endroit en un geste. */
export async function derniersDeparts(moi: string): Promise<Lieu[]> {
  const { data, error } = await supabase.from('sorties').select('id, date_sortie').eq('createur_id', moi);
  if (error) throw error;
  // L'adresse exacte est rangée à part (seuls les inscrits et l'organisateur la lisent).
  const exactes = await chargerRdvs((data ?? []).map(s => s.id));
  const jour = (t: string) => t.split('/').reverse().join('');
  const vus = new Set<string>();
  return (data ?? [])
    .map(s => ({ date_sortie: s.date_sortie as string, lieu: exactes.get(s.id)?.lieu ?? '', latitude: exactes.get(s.id)?.latitude, longitude: exactes.get(s.id)?.longitude }))
    .filter((s): s is { date_sortie: string; lieu: string; latitude: number; longitude: number } => !!s.lieu && !!s.latitude && !!s.longitude)
    .sort((a, b) => jour(b.date_sortie ?? '').localeCompare(jour(a.date_sortie ?? '')))
    .filter(s => !vus.has(s.lieu) && vus.add(s.lieu))
    .slice(0, 3)
    .map(s => {
      const [nom, ...reste] = s.lieu.split(', ');
      return { nom, detail: reste.join(', '), latitude: s.latitude, longitude: s.longitude };
    });
}
