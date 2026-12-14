import { NIVEAUX, dateComplete, resume, titreSortie, type Sortie, debutSortie } from './sorties';

const PAGE_APP = 'https://max8088.github.io/Makker/get-app/';

/**
 * Adresse à mettre dans le QR code et les messages : elle mène à l'app et désigne la sortie par le début
 * de son identifiant. Plus elle est courte, plus le QR code est simple à scanner.
 */
export const lienSortie = (s: Pick<Sortie, 'id'>) => `${PAGE_APP}?s=${s.id.slice(0, 8)}`;

/** Le message prêt à envoyer à ses amis. */
export function invitation(s: Sortie): string {
  const niveau = NIVEAUX[s.niveau]?.nom.toLowerCase();
  const lieu = s.lieu_rencontre || s.lieu;
  return [
    `${titreSortie(s)} : ${dateComplete(debutSortie(s)).toLowerCase()}.`,
    `${resume(s)}${niveau ? `, niveau ${niveau}` : ''}.`,
    lieu && `Départ : ${lieu}.`,
    `Tu viens ? ${lienSortie(s)}`,
  ].filter(Boolean).join('\n');
}

export const lienWhatsApp = (s: Sortie) => `https://wa.me/?text=${encodeURIComponent(invitation(s))}`;
