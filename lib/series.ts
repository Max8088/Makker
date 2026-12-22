import { Alert } from 'react-native';
import { supabase } from './supabase';

/** Nombre de jours entre deux dates d'une série. 0 : une seule fois. */
export type Rythme = 0 | 7 | 14;

export const RYTHMES: { id: Rythme; nom: string }[] = [
  { id: 0, nom: 'Une seule fois' },
  { id: 7, nom: 'Chaque semaine' },
  { id: 14, nom: 'Toutes les 2 semaines' },
];

export const nomRythme = (r: number | null | undefined) => RYTHMES.find(x => x.id === r && r !== 0)?.nom ?? null;

/** Fait de la sortie qu'on vient de publier la première date d'une série : le serveur crée les 8 semaines suivantes. */
export async function creerSerie(sortieId: string, rythme: Exclude<Rythme, 0>) {
  const { error } = await supabase.rpc('creer_serie', { p_sortie: sortieId, p_rythme: rythme });
  if (error) throw error;
}

/** Le rythme d'une série encore active, ou null. */
export async function rythmeDe(serieId: string | null | undefined): Promise<Rythme | null> {
  if (!serieId) return null;
  const { data, error } = await supabase.from('series').select('rythme, active').eq('id', serieId).maybeSingle();
  if (error) throw error;
  return data?.active ? (data.rythme as Rythme) : null;
}

/**
 * Supprimer une sortie. Si elle fait partie d'une série, on demande : cette date seulement, ou toute la série
 * (les dates à venir disparaissent, avec leurs inscriptions et leurs messages).
 */
export function demanderSuppression(
  sortie: { id: string; serie_id?: string | null },
  texte: string,
  apres: () => void,
) {
  const echec = (e: unknown) => {
    console.error('Erreur suppression:', e);
    Alert.alert('Suppression impossible', 'Vérifie ta connexion et réessaie.');
  };
  const cetteDate = async () => {
    const { error } = await supabase.from('sorties').delete().eq('id', sortie.id);
    if (error) echec(error);
    else apres();
  };
  const touteLaSerie = async () => {
    const { error } = await supabase.rpc('annuler_serie', { p_serie: sortie.serie_id });
    if (error) echec(error);
    else apres();
  };
  if (!sortie.serie_id) {
    Alert.alert('Supprimer la sortie ?', texte, [
      { text: 'Annuler', style: 'cancel' },
      { text: 'Supprimer', style: 'destructive', onPress: cetteDate },
    ]);
    return;
  }
  Alert.alert('Supprimer la sortie ?', 'Elle se répète. Les inscrits ne verront plus ce que tu supprimes. C’est définitif.', [
    { text: 'Cette date seulement', style: 'destructive', onPress: cetteDate },
    { text: 'Toutes les dates à venir', style: 'destructive', onPress: touteLaSerie },
    { text: 'Annuler', style: 'cancel' },
  ]);
}
