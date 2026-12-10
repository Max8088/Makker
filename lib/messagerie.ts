import { supabase } from './supabase';
import { ajouterInscrits, type Personne, type Sortie, type SortieAffichee } from './sorties';

/** Auteur des messages automatiques du chat. */
export const SYSTEME = '00000000-0000-0000-0000-000000000000';
/** Début technique des messages « X a rejoint l'aventure ». */
const PREFIXE_ARRIVEE = '__JOIN__';

export const ESPACE_MEDIAS = 'ride-media';

export type TypeMedia = 'image' | 'video';

/** Un message, de groupe ou privé. */
export type MessageChat = {
  id: string;
  auteur: string;
  contenu: string;
  created_at: string;
  media_url?: string | null;
  media_type?: TypeMedia | null;
  deleted?: boolean | null;
};

const message = (l: any, auteur: string): MessageChat => ({ ...l, auteur, contenu: l.contenu ?? '', created_at: l.created_at ?? new Date().toISOString() });
export const messageDeGroupe = (l: any) => message(l, l.user_id);
export const messagePrive = (l: any) => message(l, l.sender_id);

/** Empêche « ? », « ! » ou « : » de se retrouver seuls à la ligne suivante. */
export const ponctuation = (t: string) => t.replace(/ ([?!:;»])/g, '\u00a0$1').replace(/« /g, '«\u00a0');

/** Texte d'un message automatique, sans son préfixe technique ni ses emojis. */
export const texteSysteme = (t: string) =>
  t.replace(PREFIXE_ARRIVEE, '').replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/gu, '').trim();

export const estMessageArrivee = (t: string) => t.startsWith(PREFIXE_ARRIVEE);

/** Ce qu'on lit d'un message dans la liste des conversations. */
export function apercu(m: { contenu: string | null; media_type?: string | null; deleted?: boolean | null }): string {
  if (m.deleted) return 'Message supprimé';
  if (m.media_type === 'image') return 'Photo';
  if (m.media_type === 'video') return 'Vidéo';
  return m.contenu ?? '';
}

/** Ajoute un message reçu sans jamais le montrer deux fois : celui qu'on vient d'envoyer est déjà à l'écran. */
export function fusionner(liste: MessageChat[], recu: MessageChat): MessageChat[] {
  if (liste.some(m => m.id === recu.id)) return liste.filter(m => !(m.id.startsWith('temp-') && m.contenu === recu.contenu && m.auteur === recu.auteur));
  const provisoire = liste.findIndex(m => m.id.startsWith('temp-') && m.auteur === recu.auteur && m.contenu === recu.contenu);
  if (provisoire < 0) return [...liste, recu];
  return liste.map((m, i) => (i === provisoire ? recu : m));
}

// ─── Dates ────────────────────────────────────────────────────────────────────

const JOURS = ['Dim.', 'Lun.', 'Mar.', 'Mer.', 'Jeu.', 'Ven.', 'Sam.'];
const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];

const joursDepuis = (d: Date) => {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(d); b.setHours(0, 0, 0, 0);
  return Math.round((a.getTime() - b.getTime()) / 86400000);
};

export const heureMessage = (iso: string) => {
  const d = new Date(iso);
  return `${d.getHours()}:${String(d.getMinutes()).padStart(2, '0')}`;
};

/** Dans la liste : « 17:12 », « Hier », « Lun. », « 6 déc. » */
export function quand(iso: string): string {
  const d = new Date(iso);
  const n = joursDepuis(d);
  if (n <= 0) return heureMessage(iso);
  if (n === 1) return 'Hier';
  if (n < 7) return JOURS[d.getDay()];
  return `${d.getDate()} ${MOIS[d.getMonth()]}`;
}

/** Séparateur entre deux jours d'une conversation : « Aujourd'hui », « Hier », « Dim. 6 déc. » */
export function jourMessage(iso: string): string {
  const d = new Date(iso);
  const n = joursDepuis(d);
  if (n <= 0) return 'Aujourd’hui';
  if (n === 1) return 'Hier';
  return `${JOURS[d.getDay()]} ${d.getDate()} ${MOIS[d.getMonth()]}`;
}

// ─── Conversations de groupe (une par sortie) ─────────────────────────────────

export type Groupe = SortieAffichee & { nonLus: number; dernier: { quand: string; texte: string } | null };

/** Une sortie passe dans « Passées » le lendemain de son départ. */
export const estPassee = (s: { debut: Date }) => joursDepuis(s.debut) > 0;

async function mesSorties(moi: string): Promise<Sortie[]> {
  const [creees, parts] = await Promise.all([
    supabase.from('sorties').select('*').eq('createur_id', moi),
    supabase.from('participations').select('sortie_id').eq('user_id', moi),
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

export async function chargerGroupes(moi: string): Promise<Groupe[]> {
  const sorties = await ajouterInscrits(await mesSorties(moi));
  if (sorties.length === 0) return [];
  const ids = sorties.map(s => s.id);
  const [lectures, messages] = await Promise.all([
    supabase.from('conversation_reads').select('sortie_id, last_read_at').eq('user_id', moi).in('sortie_id', ids),
    supabase.from('messages').select('sortie_id, user_id, contenu, media_type, created_at').in('sortie_id', ids).eq('deleted', false).order('created_at', { ascending: false }),
  ]);
  if (lectures.error) throw lectures.error;
  if (messages.error) throw messages.error;
  const lu = new Map((lectures.data ?? []).map(l => [l.sortie_id, new Date(l.last_read_at).getTime()]));

  const groupes = sorties.map(s => {
    const fil = (messages.data ?? []).filter(m => m.sortie_id === s.id);
    const m = fil[0];
    const prenom = m && (m.user_id === moi ? 'Toi' : s.inscrits.find(p => p.id === m.user_id)?.prenom ?? 'Quelqu’un');
    return {
      ...s,
      nonLus: fil.filter(x => x.user_id !== moi && new Date(x.created_at).getTime() > (lu.get(s.id) ?? 0)).length,
      dernier: m ? { quand: m.created_at, texte: m.user_id === SYSTEME ? texteSysteme(m.contenu ?? '') : `${prenom} : ${apercu(m)}` } : null,
    };
  });

  // Les conversations actives d'abord, puis les sorties les plus proches.
  return groupes.sort((a, b) => {
    if (a.dernier && b.dernier) return b.dernier.quand.localeCompare(a.dernier.quand);
    if (a.dernier || b.dernier) return a.dernier ? -1 : 1;
    return a.debut.getTime() - b.debut.getTime();
  });
}

export async function marquerGroupeLu(sortieId: string, moi: string) {
  const { error } = await supabase.from('conversation_reads')
    .upsert({ sortie_id: sortieId, user_id: moi, last_read_at: new Date().toISOString() }, { onConflict: 'sortie_id,user_id' });
  if (error) console.error('Erreur marquerGroupeLu:', error);
}

// ─── Conversations privées ────────────────────────────────────────────────────

export type ConversationPrivee = { personne: Personne; nonLus: number; dernier: { quand: string; texte: string } };

export async function chargerPrives(moi: string): Promise<ConversationPrivee[]> {
  const { data: messages, error } = await supabase
    .from('direct_messages').select('sender_id, receiver_id, contenu, media_type, created_at, deleted')
    .or(`sender_id.eq.${moi},receiver_id.eq.${moi}`).order('created_at', { ascending: false });
  if (error) throw error;
  const autre = (m: { sender_id: string; receiver_id: string }) => (m.sender_id === moi ? m.receiver_id : m.sender_id);
  const ids = [...new Set((messages ?? []).map(autre))];
  if (ids.length === 0) return [];
  const [profils, lectures] = await Promise.all([
    supabase.from('profiles').select('id, prenom, avatar_url').in('id', ids),
    supabase.from('direct_reads').select('partner_id, last_read_at').eq('user_id', moi),
  ]);
  if (profils.error) throw profils.error;
  if (lectures.error) throw lectures.error;
  const lu = new Map((lectures.data ?? []).map(l => [l.partner_id, new Date(l.last_read_at).getTime()]));
  // `ids` est déjà dans l'ordre du message le plus récent.
  return ids.flatMap(id => {
    const personne = (profils.data ?? []).find(p => p.id === id);
    if (!personne) return [];
    const fil = (messages ?? []).filter(m => autre(m) === id);
    return [{
      personne,
      nonLus: fil.filter(m => m.sender_id === id && !m.deleted && new Date(m.created_at).getTime() > (lu.get(id) ?? 0)).length,
      dernier: { quand: fil[0].created_at, texte: `${fil[0].sender_id === moi ? 'Toi : ' : ''}${apercu(fil[0])}` },
    }];
  });
}

export async function marquerPriveLu(autre: string, moi: string) {
  const { error } = await supabase.from('direct_reads')
    .upsert({ user_id: moi, partner_id: autre, last_read_at: new Date().toISOString() }, { onConflict: 'user_id,partner_id' });
  if (error) console.error('Erreur marquerPriveLu:', error);
}

/** Nombre de conversations avec au moins un message non lu (pastille de l'onglet Messages). */
export async function compterNonLus(moi: string): Promise<number> {
  const [creees, parts, recus, luPrives] = await Promise.all([
    supabase.from('sorties').select('id').eq('createur_id', moi),
    supabase.from('participations').select('sortie_id').eq('user_id', moi),
    supabase.from('direct_messages').select('sender_id, created_at').eq('receiver_id', moi).eq('deleted', false),
    supabase.from('direct_reads').select('partner_id, last_read_at').eq('user_id', moi),
  ]);
  const ids = [...new Set([...(creees.data ?? []).map(s => s.id), ...(parts.data ?? []).map(p => p.sortie_id)])];
  const [messages, lus] = ids.length === 0 ? [{ data: [] }, { data: [] }] : await Promise.all([
    supabase.from('messages').select('sortie_id, created_at').in('sortie_id', ids).eq('deleted', false).neq('user_id', moi),
    supabase.from('conversation_reads').select('sortie_id, last_read_at').eq('user_id', moi).in('sortie_id', ids),
  ]);
  const temps = (iso?: string) => (iso ? new Date(iso).getTime() : 0);
  const lu = new Map([
    ...(lus.data ?? []).map(l => [l.sortie_id, temps(l.last_read_at)] as const),
    ...(luPrives.data ?? []).map(l => [l.partner_id, temps(l.last_read_at)] as const),
  ]);
  const nonLues = new Set([
    ...(messages.data ?? []).filter(m => temps(m.created_at) > (lu.get(m.sortie_id) ?? 0)).map(m => m.sortie_id),
    ...(recus.data ?? []).filter(m => temps(m.created_at) > (lu.get(m.sender_id) ?? 0)).map(m => m.sender_id),
  ]);
  return nonLues.size;
}

// ─── Médias ───────────────────────────────────────────────────────────────────

const TYPES: Record<string, string> = {
  jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp', heic: 'image/heic', mp4: 'video/mp4', mov: 'video/quicktime', m4v: 'video/x-m4v',
};

/** Extension et type d'un fichier choisi dans le téléphone. */
export function formatMedia(uri: string, type: TypeMedia): { ext: string; mime: string } {
  let ext = uri.split('?')[0].split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'jpeg') ext = 'jpg';
  const parDefaut = type === 'image' ? 'jpg' : 'mp4';
  const connu = TYPES[ext]?.startsWith(type === 'image' ? 'image/' : 'video/');
  return connu ? { ext, mime: TYPES[ext] } : { ext: parDefaut, mime: TYPES[parDefaut] };
}
