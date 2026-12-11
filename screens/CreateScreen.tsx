import React, { useState } from 'react';
import { View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import BarreEtat from '../components/BarreEtat';
import AssistantSortie from '../components/creer/AssistantSortie';
import VoiciTonAffiche from '../components/creer/VoiciTonAffiche';
import { debutSortie, type Sortie, type SortieAffichee } from '../lib/sorties';
import { useCouleurs } from '../theme';

/** Onglet « + » : créer une sortie, puis partager son affiche. */
export default function CreateScreen() {
  const c = useCouleurs();
  const navigation = useNavigation<any>();
  const [publiee, setPubliee] = useState<{ ligne: Sortie; affiche: SortieAffichee } | null>(null);

  const fermer = () => {
    setPubliee(null);
    if (navigation.canGoBack()) navigation.goBack();
    else navigation.navigate('Feed');
  };
  const voir = (ligne: Sortie) => {
    setPubliee(null);
    navigation.navigate('Feed', { ouvrir: ligne });
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.fond }}>
      <BarreEtat surFondClair={!c.sombre} />
      {publiee ? (
        <VoiciTonAffiche sortie={publiee.affiche} onFermer={fermer} onVoir={() => voir(publiee.ligne)} />
      ) : (
        <AssistantSortie
          onFermer={fermer}
          onEnregistree={ligne => setPubliee({ ligne, affiche: { ...ligne, debut: debutSortie(ligne), inscrits: [] } })}
        />
      )}
    </View>
  );
}
