import React, { useEffect, useState } from 'react';
import { Image, View, type StyleProp, type ViewStyle } from 'react-native';
import { adressePhoto, type Photo } from '../lib/photos';
import { infosSport } from '../lib/sorties';
import { MARQUE, useCouleurs } from '../theme';
import Icone from './ui/Icone';

type Props = {
  photo: Photo | null;
  largeur: number;
  hauteur: number;
  mini?: boolean;
  /** Sport dont l'icône remplace la photo si elle manque ou ne charge pas. */
  sport?: string;
  /** Prévient quand la photo est vraiment affichée (pour la couleur de l'heure, en haut de l'écran). */
  onAffichee?: (oui: boolean) => void;
  style?: StyleProp<ViewStyle>;
};

/** Photo recadrée sur son point important, quel que soit le format du cadre. */
export default function PhotoCadree({ photo, largeur, hauteur, mini, sport, onAffichee, style }: Props) {
  const c = useCouleurs();
  const [echec, setEchec] = useState(false);
  const adresse = photo ? adressePhoto(photo, mini) : null;
  useEffect(() => {
    setEchec(false);
    return () => onAffichee?.(false);
  }, [adresse]);

  let cadrage = null;
  if (photo) {
    const l = Math.max(largeur, hauteur * photo.ratio) * ((mini ? photo.zoomMini : photo.zoom) ?? 1);
    const h = l / photo.ratio;
    const borne = (v: number, min: number) => Math.min(0, Math.max(min, v));
    cadrage = {
      position: 'absolute' as const, width: l, height: h,
      left: borne(largeur / 2 - photo.x * l, largeur - l),
      top: borne(hauteur / 2 - photo.y * h, hauteur - h),
    };
  }

  return (
    <View style={[{ width: largeur, height: hauteur, overflow: 'hidden', backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' }, style]}>
      {sport && <Icone nom={infosSport(sport).icone} taille={Math.min(72, hauteur * 0.42)} couleur={c.filet} poids="gras" />}
      {adresse && !echec && (
        <Image source={{ uri: adresse }} style={cadrage} onLoad={() => onAffichee?.(true)} onError={() => setEchec(true)} accessibilityIgnoresInvertColors />
      )}
    </View>
  );
}

/** Léger fondu sombre sous l'heure et la batterie, pour qu'elles restent lisibles sur une photo claire. */
export function FonduHaut({ haut }: { haut: number }) {
  return (
    <Image
      source={require('../assets/fondu-haut.png')} resizeMode="stretch" pointerEvents="none" accessibilityIgnoresInvertColors
      style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: haut + 44 }}
    />
  );
}

type PropsEntete = Omit<Props, 'mini' | 'style'> & {
  /** Hauteur réservée à l'heure et à la batterie, en haut de l'iPhone. */
  haut: number;
};

/**
 * Photo en tête d'écran. Si son haut est clair et calme, elle monte jusqu'en haut.
 * Sinon elle commence sous l'heure, sur une bande navy : l'heure reste toujours lisible.
 */
export function PhotoEntete({ haut, ...props }: PropsEntete) {
  if (!props.photo || props.photo.hautClair) {
    return (
      <View>
        <PhotoCadree {...props} />
        <FonduHaut haut={haut} />
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: MARQUE.navy, paddingTop: haut }}>
      <PhotoCadree {...props} hauteur={props.hauteur - haut} />
    </View>
  );
}
