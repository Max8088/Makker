import { supabase } from './supabase';

/**
 * Le point de rendez-vous exact. La base ne le donne qu'aux inscrits, à l'organisateur et aux admins.
 * Les autres ne voient que la commune et le centre d'une case d'environ 500 m.
 */
export type Rdv = { lieu: string; latitude: number | null; longitude: number | null };

/** Rayon du cercle montré avant l'inscription, en mètres : le vrai point est toujours dedans. */
export const RAYON_RDV = 500;

/** L'adresse exacte, si on y a droit. Sinon null. */
export async function chargerRdv(sortieId: string): Promise<Rdv | null> {
  const { data, error } = await supabase.from('sorties_rdv').select('lieu_rencontre, latitude, longitude').eq('sortie_id', sortieId).maybeSingle();
  if (error) throw error;
  return data ? { lieu: data.lieu_rencontre ?? '', latitude: data.latitude, longitude: data.longitude } : null;
}

/** Les adresses exactes de plusieurs sorties (celles qu'on organise ou qu'on a rejointes). */
export async function chargerRdvs(ids: string[]): Promise<Map<string, Rdv>> {
  if (ids.length === 0) return new Map();
  const { data, error } = await supabase.from('sorties_rdv').select('sortie_id, lieu_rencontre, latitude, longitude').in('sortie_id', ids);
  if (error) throw error;
  return new Map((data ?? []).map(r => [r.sortie_id, { lieu: r.lieu_rencontre ?? '', latitude: r.latitude, longitude: r.longitude }]));
}
