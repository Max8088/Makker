import React from 'react';
import { Platform } from 'react-native';
import Constants from 'expo-constants';
import MapView, { PROVIDER_GOOGLE, type MapViewProps } from 'react-native-maps';
import { useAmbiance, useCouleurs } from '../theme';
import { styleCarte } from '../theme/carte';

/**
 * Google Maps demande une clé, mise dans l'app au moment du build (voir app.config.js). Une version fabriquée sans
 * elle garde le plan d'Apple : demander Google sans la clé ferait planter l'app.
 */
export const GOOGLE = Platform.OS === 'android' || Constants.expoConfig?.extra?.carteGoogle === true;

/** Toutes les cartes de l'app passent par ici, pour avoir le même plan aux couleurs de Makker. */
export default function Carte({ ref, ...reste }: MapViewProps & { ref?: React.Ref<MapView> }) {
  const c = useCouleurs();
  const { ambiance } = useAmbiance();
  return (
    <MapView
      ref={ref}
      provider={GOOGLE ? PROVIDER_GOOGLE : undefined}
      customMapStyle={GOOGLE ? styleCarte(ambiance) : undefined}
      mapType={!GOOGLE && Platform.OS === 'ios' ? 'mutedStandard' : 'standard'}
      userInterfaceStyle={c.sombre ? 'dark' : 'light'}
      showsPointsOfInterests={false} showsCompass={false} toolbarEnabled={false} rotateEnabled={false} pitchEnabled={false}
      {...reste}
    />
  );
}
