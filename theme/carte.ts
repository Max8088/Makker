import type { MapStyleElement } from 'react-native-maps';
import type { Ambiance } from './couleurs';

type Palette = { sol: string; parc: string; eau: string; rue: string; avenue: string; autoroute: string; nom: string; ville: string };

const PALETTES: Record<Ambiance, Palette> = {
  nuit: { sol: '#101126', parc: '#15172F', eau: '#3A33A6', rue: '#1E2040', avenue: '#2C2F58', autoroute: '#3F4380', nom: '#A5A7CC', ville: '#FFFFFF' },
  nuitClaire: { sol: '#1D1F45', parc: '#23264F', eau: '#4A42C4', rue: '#2D3066', avenue: '#3D4180', autoroute: '#5458A0', nom: '#DCDEF2', ville: '#FFFFFF' },
  jour: { sol: '#F3F3F9', parc: '#E8EAF0', eau: '#C3BEF7', rue: '#FFFFFF', avenue: '#DCDDEC', autoroute: '#C9CADC', nom: '#5C5F86', ville: '#101126' },
};

/** Le plan Google Maps aux couleurs de Makker : les rues, l'eau et les villes. Pas de commerces ni de transports. */
export function styleCarte(ambiance: Ambiance): MapStyleElement[] {
  const p = PALETTES[ambiance];
  const cache = [{ visibility: 'off' }];
  return [
    { elementType: 'geometry', stylers: [{ color: p.sol }] },
    { elementType: 'labels.icon', stylers: cache },
    { elementType: 'labels.text.fill', stylers: [{ color: p.nom }] },
    { elementType: 'labels.text.stroke', stylers: [{ color: p.sol }] },
    { featureType: 'administrative', elementType: 'geometry', stylers: cache },
    { featureType: 'administrative.locality', elementType: 'labels.text.fill', stylers: [{ color: p.ville }] },
    { featureType: 'poi', stylers: cache },
    { featureType: 'poi.park', elementType: 'geometry', stylers: [{ visibility: 'on' }, { color: p.parc }] },
    { featureType: 'transit', stylers: cache },
    { featureType: 'road', elementType: 'geometry.stroke', stylers: cache },
    { featureType: 'road', elementType: 'geometry.fill', stylers: [{ color: p.rue }] },
    { featureType: 'road.arterial', elementType: 'geometry.fill', stylers: [{ color: p.avenue }] },
    { featureType: 'road.highway', elementType: 'geometry.fill', stylers: [{ color: p.autoroute }] },
    { featureType: 'road.local', elementType: 'labels', stylers: cache },
    { featureType: 'water', elementType: 'geometry', stylers: [{ color: p.eau }] },
    { featureType: 'water', elementType: 'labels', stylers: cache },
  ];
}
