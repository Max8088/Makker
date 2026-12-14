import React, { useState } from 'react';
import { Image, View } from 'react-native';
import type { Personne } from '../lib/sorties';
import { useCouleurs } from '../theme';
import Texte from './ui/Texte';

/** Photo ronde d'une personne, ou son initiale. */
export function Avatar({ personne, taille = 30, contour }: { personne: Personne; taille?: number; contour?: string }) {
  const c = useCouleurs();
  const [echec, setEchec] = useState(false);
  const bord = contour ? 2 : 0;
  return (
    <View style={{
      width: taille + bord * 2, height: taille + bord * 2, borderRadius: taille, borderWidth: bord,
      borderColor: contour, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: c.avatar,
    }}>
      {personne.avatar_url && !echec ? (
        <Image source={{ uri: personne.avatar_url }} style={{ width: taille, height: taille, borderRadius: taille / 2 }} onError={() => setEchec(true)} />
      ) : (
        <Texte variante="detailFort" maxFontSizeMultiplier={1} style={{ color: c.surAvatar, fontSize: Math.max(11, taille * 0.4), lineHeight: taille }}>
          {(personne.prenom || '?').trim().charAt(0).toUpperCase()}
        </Texte>
      )}
    </View>
  );
}

/** Pile de visages qui se chevauchent. `contour` est la couleur du fond derrière. */
export function PileAvatars({ personnes, taille = 30, max = 4, contour }: { personnes: Personne[]; taille?: number; max?: number; contour: string }) {
  return (
    <View style={{ flexDirection: 'row' }} accessible={false}>
      {personnes.slice(0, max).map((p, i) => (
        <View key={p.id} style={{ marginLeft: i === 0 ? -2 : -taille * 0.3 }}>
          <Avatar personne={p} taille={taille} contour={contour} />
        </View>
      ))}
    </View>
  );
}
