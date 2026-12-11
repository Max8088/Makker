import * as ImagePicker from 'expo-image-picker';
import { formatMedia } from './messagerie';
import { NIVEAUX, repere, type Niveau } from './niveaux';
import { SPORTS, infosSport, type Personne, type Sortie, type Sport } from './sorties';
import { supabase } from './supabase';
import { envoyerFichier } from './upload';

/** Ce que tout le monde voit d'une personne. */
export type ProfilPublic = Personne & { ville: string | null; sport_principal: string | null; niveau: string | null; sports?: unknown; created_at: string | null };
/** Un sport et le niveau de la personne dans ce sport. */
export type SportPratique = { sport: Sport; niveau: Niveau };
/** Mon profil, avec ce que je peux modifier. */
export type Profil = ProfilPublic & { nom: string | null; genre: string | null; creneaux: unknown; is_admin: boolean | null; alertes_sorties?: boolean | null };

export const CRENEAUX: Record<string, string> = { matin: 'Matin', aprem: 'Après-midi', soir: 'Soir', weekend: 'Week-end' };
export const GENRES: Record<string, string> = { femme: 'Femme', homme: 'Homme', non_precise: 'Non précisé' };

export async function chargerMonProfil(id: string): Promise<Profil> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function chargerProfil(id: string): Promise<ProfilPublic> {
  const { data, error } = await supabase.from('profiles').select('id, prenom, avatar_url, ville, sport_principal, niveau, sports, created_at').eq('id', id).single();
  if (error) throw error;
  return data;
}

/** Créneaux enregistrés. En base c'est du texte, parfois abîmé par une ancienne version : on ne garde que les valeurs connues. */
export function lireCreneaux(valeur: unknown): string[] {
  let liste = valeur;
  if (typeof valeur === 'string') {
    try { liste = JSON.parse(valeur); } catch { liste = []; }
  }
  return Array.isArray(liste) ? Object.keys(CRENEAUX).filter(id => (liste as unknown[]).includes(id)) : [];
}

/** Sports d'une personne, le principal d'abord. Les profils d'avant n'avaient qu'un sport et un niveau. */
export function lireSports(p: { sports?: unknown; sport_principal?: string | null; niveau?: string | null }): SportPratique[] {
  const bon = (s: any): s is SportPratique => !!s && s.sport in SPORTS && s.niveau in NIVEAUX;
  const liste = Array.isArray(p.sports) ? p.sports.filter(bon) : [];
  if (liste.length > 0) return liste;
  const ancien = { sport: p.sport_principal, niveau: p.niveau ?? 'intermediaire' };
  return bon(ancien) ? [ancien] : [];
}

/** Ce qu'on enregistre. Les deux anciennes colonnes suivent le sport principal, pour les anciennes versions de l'app. */
export const ecrireSports = (sports: SportPratique[]) => ({
  sports, sport_principal: sports[0]?.sport ?? null, niveau: sports[0]?.niveau ?? null,
});

/** Fait choisir une photo, l'envoie et l'enregistre. Rend son adresse, ou null si la personne a renoncé. */
export async function changerAvatar(moi: string): Promise<string | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], quality: 0.5 });
  if (r.canceled || !r.assets[0]) return null;
  const { ext, mime } = formatMedia(r.assets[0].uri, 'image');
  const adresse = await envoyerFichier('avatars', `${moi}-${Date.now()}.${ext}`, r.assets[0].uri, mime);
  const { error } = await supabase.from('profiles').update({ avatar_url: adresse }).eq('id', moi);
  if (error) throw error;
  return adresse;
}

// ─── Ce qu'on a fait ──────────────────────────────────────────────────────────

const nombre = (t?: string | null) => parseFloat((String(t ?? '').match(/\d+(?:[.,]\d+)?/)?.[0] ?? '0').replace(',', '.'));
/** « 12 355 » */
export const milliers = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+$)/g, ' ');

export const bilan = (sorties: Sortie[]) => ({
  sorties: sorties.length,
  km: sorties.reduce((t, s) => t + nombre(s.distance), 0),
  denivele: sorties.reduce((t, s) => t + nombre(s.elevation), 0),
});

const estVelo = (sport: string) => sport === 'route' || sport === 'vtt';

/** Vitesse (km/h) ou allure (secondes par km) annoncée d'une sortie. */
function rythme(s: Sortie): number | null {
  if (estVelo(s.sport)) return nombre(s.allure) || null;
  const [, min, sec = '0'] = String(s.allure ?? '').match(/^\s*(\d{1,2})(?:\D+(\d{1,2}))?/) ?? [];
  return min ? Number(min) * 60 + Number(sec) : null;
}

/**
 * Sports d'une personne : « Route, intermédiaire » et « 24 km/h sur ses 8 dernières sorties ».
 * Le rythme est la moyenne de ce qui était annoncé sur ses sorties passées. Sans sortie, on donne le repère de son niveau.
 */
export function pratique(profil: ProfilPublic, passees: Sortie[]): { sport: string; titre: string; detail: string | null }[] {
  const parSport = new Map<string, Sortie[]>();
  passees.forEach(s => parSport.set(s.sport, [...(parSport.get(s.sport) ?? []), s]));
  const choisis = lireSports(profil);
  const autres = [...parSport.keys()].filter(s => !choisis.some(x => x.sport === s)).sort((a, b) => parSport.get(b)!.length - parSport.get(a)!.length);

  return [...choisis.map(x => x.sport), ...autres].map(sport => {
    const niveau = choisis.find(x => x.sport === sport)?.niveau;
    const dernieres = (parSport.get(sport) ?? []).filter(s => rythme(s)).slice(0, 8);
    const n = dernieres.length;
    let detail = niveau ? repere(sport, niveau) : null;
    if (n > 0) {
      const moyenne = Math.round(dernieres.reduce((t, s) => t + rythme(s)!, 0) / n);
      const vitesse = estVelo(sport) ? `${moyenne} km/h` : `${Math.floor(moyenne / 60)}’${String(moyenne % 60).padStart(2, '0')}/km`;
      detail = `${vitesse} sur ${n === 1 ? 'sa dernière sortie' : `ses ${n} dernières sorties`}`;
    }
    return { sport, titre: [infosSport(sport).nom, niveau && NIVEAUX[niveau].nom.toLowerCase()].filter(Boolean).join(', '), detail };
  });
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « novembre 2026 » */
export const moisAnnee = (iso: string) => { const d = new Date(iso); return `${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
/** « 6 décembre » */
export const jourMois = (d: Date) => `${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]}`;

/** « a, b et c » */
const enListe = (l: string[], mot = 'et') => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} ${mot} ${l[l.length - 1]}`);

/** Fin de l'inscription : « 5 sorties t'attendent près de Lyon : 3 route et 2 running. Pas encore de VTT. » */
export function texteSorties(sorties: { sport: string }[], choisis: Sport[]): string {
  const sports = choisis.length > 0 ? choisis : (Object.keys(SPORTS) as Sport[]);
  const nom = (s: Sport) => (s === 'vtt' ? 'VTT' : SPORTS[s].nom.toLowerCase());
  const comptes = sports.map(s => ({ nom: nom(s), n: sorties.filter(x => x.sport === s).length }));
  const avec = comptes.filter(x => x.n > 0);
  if (avec.length === 0) return `Pas encore de sortie ${enListe(sports.map(nom), 'ni')}. Lance la première : les autres te rejoindront.`;
  const total = avec.reduce((t, x) => t + x.n, 0);
  const quoi = avec.length === 1 ? ` ${avec[0].nom}` : '';
  const detail = avec.length > 1 ? ` : ${enListe(avec.map(x => `${x.n} ${x.nom}`))}` : '';
  const sans = choisis.length > 0 ? comptes.filter(x => x.n === 0).map(x => x.nom) : [];
  return `${total === 1 ? `Une sortie${quoi} t’attend` : `${total} sorties${quoi} t’attendent`} près de Lyon${detail}.${sans.length ? ` Pas encore de ${enListe(sans, 'ni de')}.` : ''}`;
}

// ─── Blocage et signalement ───────────────────────────────────────────────────

export async function estBloque(autre: string, moi: string): Promise<boolean> {
  const { data, error } = await supabase.from('blocked_users').select('id').eq('blocker_id', moi).eq('blocked_id', autre).maybeSingle();
  if (error) throw error;
  return !!data;
}

export async function bloquer(autre: string, moi: string) {
  const { error } = await supabase.from('blocked_users').insert({ blocker_id: moi, blocked_id: autre });
  if (error) throw error;
}

export async function debloquer(autre: string, moi: string) {
  const { error } = await supabase.from('blocked_users').delete().eq('blocker_id', moi).eq('blocked_id', autre);
  if (error) throw error;
}

/** `extrait` : le message privé signalé. Personne d'autre ne peut le lire, il faut donc le joindre pour que l'équipe juge. */
export async function signalerProfil(autre: string, moi: string, reason: string, extrait?: string) {
  const { error } = await supabase.from('reports').insert({ reporter_id: moi, reported_user_id: autre, reason: extrait ? `${reason} (message privé : « ${extrait.slice(0, 500)} »)` : reason });
  if (error) throw error;
}
