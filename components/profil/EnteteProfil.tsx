import React from 'react';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { photoDeProfil } from '../../lib/photos';
import type { ProfilPublic } from '../../lib/profils';
import { MARGE, creerStyles } from '../../theme';
import { Avatar } from '../Avatars';
import { PhotoEntete } from '../PhotoCadree';
import Texte from '../ui/Texte';

/** Hauteur de la photo, sans compter la place de l'heure. */
export const HAUTEUR_PHOTO = 186;
const AVATAR = 104;

type Props = {
  profil: Pick<ProfilPublic, 'id' | 'prenom' | 'ville' | 'sport_principal' | 'avatar_url'>;
  onPhotoAffichee?: (oui: boolean) => void;
  /** Sur mon profil : toucher ma photo ouvre les réglages. */
  onAvatar?: () => void;
};

/** Haut d'un profil : la photo, l'avatar, le prénom et la ville. */
export default function EnteteProfil({ profil, onPhotoAffichee, onAvatar }: Props) {
  const styles = useStyles();
  const { width: largeur } = useWindowDimensions();
  const haut = useSafeAreaInsets().top;
  return (
    <View>
      <PhotoEntete
        photo={photoDeProfil(profil)} sport={profil.sport_principal ?? undefined} largeur={largeur} hauteur={HAUTEUR_PHOTO + haut}
        haut={haut} onAffichee={onPhotoAffichee}
      />
      <View style={styles.identite}>
        <Pressable
          style={styles.anneau} onPress={onAvatar} disabled={!onAvatar}
          accessibilityRole={onAvatar ? 'button' : 'image'} accessibilityLabel={onAvatar ? 'Modifier mon profil' : `Photo de ${profil.prenom}`}
        >
          <Avatar personne={profil} taille={AVATAR} />
        </Pressable>
        <Texte variante="ecran" accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>{profil.prenom}</Texte>
        {!!profil.ville && <Texte variante="corps" couleur="texteDoux">{profil.ville}</Texte>}
      </View>
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  identite: { paddingHorizontal: MARGE, marginTop: -AVATAR / 2 - 6 },
  anneau: { alignSelf: 'flex-start', marginLeft: -6, marginBottom: 10, padding: 6, borderRadius: AVATAR, backgroundColor: c.fond },
}));
