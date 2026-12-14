import type { SortieAffichee } from './sorties';

export type Point = { latitude: number; longitude: number };
export type Zone = Point & { latitudeDelta: number; longitudeDelta: number };

/** Vue de départ : Lyon et ses environs. */
export const LYON: Zone = { latitude: 45.767, longitude: 4.836, latitudeDelta: 0.16, longitudeDelta: 0.16 };

// ─── Quand ────────────────────────────────────────────────────────────────────

export type Periode = 'weekend' | 'semaine' | 'toutes';
export const PERIODES: { id: Periode; nom: string }[] = [
  { id: 'weekend', nom: 'Ce week-end' }, { id: 'semaine', nom: '7 jours' }, { id: 'toutes', nom: 'Toutes' },
];

/** Nombre de jours d'ici à cette date : 0 aujourd'hui, 1 demain. */
function joursDici(d: Date): number {
  const a = new Date(); a.setHours(0, 0, 0, 0);
  const b = new Date(d); b.setHours(0, 0, 0, 0);
  return Math.round((b.getTime() - a.getTime()) / 86400000);
}

export function dansPeriode(d: Date, periode: Periode): boolean {
  if (periode === 'toutes') return true;
  const n = joursDici(d);
  if (periode === 'semaine') return n <= 7;
  // Le week-end en cours, ou le prochain : le dimanche au plus tard.
  const dimanche = (7 - new Date().getDay()) % 7;
  return n <= dimanche && (d.getDay() === 0 || d.getDay() === 6);
}

/** La première période où il y a quelque chose à voir. */
export const periodeUtile = (sorties: SortieAffichee[]): Periode =>
  PERIODES.find(p => sorties.some(s => dansPeriode(s.debut, p.id)))?.id ?? 'weekend';

// ─── Où ───────────────────────────────────────────────────────────────────────

/** Le milieu de ces points s'ils sont tout proches les uns des autres, sinon rien. */
export function zoneSerree(points: Point[]): Point | null {
  const milieu = (cle: keyof Point) => {
    const v = points.map(p => p[cle]);
    return { centre: (Math.min(...v) + Math.max(...v)) / 2, ecart: Math.max(...v) - Math.min(...v) };
  };
  const la = milieu('latitude');
  const lo = milieu('longitude');
  return la.ecart < 0.025 && lo.ecart < 0.025 ? { latitude: la.centre, longitude: lo.centre } : null;
}

/** Place de chaque sortie sur la carte. Celles qui partent du même endroit sont mises en rond, pour qu'aucune n'en cache une autre. */
export function placer(sorties: SortieAffichee[]): Map<string, Point> {
  const groupes = new Map<string, SortieAffichee[]>();
  sorties.forEach(s => {
    const cle = `${s.latitude!.toFixed(4)},${s.longitude!.toFixed(4)}`;
    groupes.set(cle, [...(groupes.get(cle) ?? []), s]);
  });
  const points = new Map<string, Point>();
  groupes.forEach(liste => liste.forEach((s, i) => {
    const angle = (2 * Math.PI * i) / liste.length;
    const ecart = liste.length > 1 ? 0.0016 : 0;
    points.set(s.id, {
      latitude: s.latitude! + ecart * Math.cos(angle),
      // Un degré de longitude est plus court qu'un degré de latitude : on compense pour que le rond reste rond.
      longitude: s.longitude! + (ecart * Math.sin(angle)) / Math.cos((s.latitude! * Math.PI) / 180),
    });
  }));
  return points;
}
