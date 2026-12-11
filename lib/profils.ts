import * as ImagePicker from 'expo-image-picker';
import { formatMedia } from './messagerie';
import { infosSport, type Personne, type Sortie } from './sorties';
import { supabase } from './supabase';
import { envoyerFichier } from './upload';

/** Ce que tout le monde voit d'une personne. */
export type ProfilPublic = Personne & { ville: string | null; sport_principal: string | null; niveau: string | null; created_at: string | null };
/** Mon profil, avec ce que je peux modifier. */
export type Profil = ProfilPublic & { nom: string | null; genre: string | null; creneaux: unknown; is_admin: boolean | null };

/** Niveau d'une personne (en base, les mêmes mots que pour les sorties : facile, intermediaire, difficile). */
export const NIVEAUX_PERSONNE: Record<string, string> = { facile: 'Débutant', intermediaire: 'Intermédiaire', difficile: 'Confirmé' };
export const CRENEAUX: Record<string, string> = { matin: 'Matin', aprem: 'Après-midi', soir: 'Soir', weekend: 'Week-end' };
export const GENRES: Record<string, string> = { femme: 'Femme', homme: 'Homme', non_precise: 'Non précisé' };

export async function chargerMonProfil(id: string): Promise<Profil> {
  const { data, error } = await supabase.from('profiles').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function chargerProfil(id: string): Promise<ProfilPublic> {
  const { data, error } = await supabase.from('profiles').select('id, prenom, avatar_url, ville, sport_principal, niveau, created_at').eq('id', id).single();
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
 * Sports d'une personne, le principal d'abord : « Route, niveau intermédiaire » et « 24 km/h sur ses 8 dernières sorties ».
 * Le rythme est la moyenne de ce qui était annoncé sur ses sorties passées.
 */
export function pratique(profil: ProfilPublic, passees: Sortie[]): { sport: string; titre: string; detail: string | null }[] {
  const parSport = new Map<string, Sortie[]>();
  passees.forEach(s => parSport.set(s.sport, [...(parSport.get(s.sport) ?? []), s]));
  const principal = profil.sport_principal;
  const autres = [...parSport.keys()].filter(s => s !== principal).sort((a, b) => parSport.get(b)!.length - parSport.get(a)!.length);
  const niveau = NIVEAUX_PERSONNE[profil.niveau ?? '']?.toLowerCase();

  return [...(principal ? [principal] : []), ...autres].map(sport => {
    const dernieres = (parSport.get(sport) ?? []).filter(s => rythme(s)).slice(0, 8);
    const n = dernieres.length;
    let detail: string | null = null;
    if (n > 0) {
      const moyenne = Math.round(dernieres.reduce((t, s) => t + rythme(s)!, 0) / n);
      const vitesse = estVelo(sport) ? `${moyenne} km/h` : `${Math.floor(moyenne / 60)}’${String(moyenne % 60).padStart(2, '0')}/km`;
      detail = `${vitesse} sur ${n === 1 ? 'sa dernière sortie' : `ses ${n} dernières sorties`}`;
    }
    return { sport, titre: `${infosSport(sport).nom}${sport === principal && niveau ? `, niveau ${niveau}` : ''}`, detail };
  });
}

const MOIS = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
/** « novembre 2026 » */
export const moisAnnee = (iso: string) => { const d = new Date(iso); return `${MOIS[d.getMonth()]} ${d.getFullYear()}`; };
/** « 6 décembre » */
export const jourMois = (d: Date) => `${d.getDate() === 1 ? '1er' : d.getDate()} ${MOIS[d.getMonth()]}`;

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

export async function signalerProfil(autre: string, moi: string, reason: string) {
  const { error } = await supabase.from('reports').insert({ reporter_id: moi, reported_user_id: autre, reason });
  if (error) throw error;
}
