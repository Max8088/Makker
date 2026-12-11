import React from 'react';
import { View } from 'react-native';
import BarreEtat from '../components/BarreEtat';
import SwipeBack from '../components/SwipeBack';
import AssistantSortie from '../components/creer/AssistantSortie';
import type { Sortie } from '../lib/sorties';
import { useCouleurs } from '../theme';

type Props = { sortie: Sortie; onBack: () => void; onSaved: () => void };

/** Modifier une sortie : les mêmes trois étapes que pour la créer. */
export default function EditRideScreen({ sortie, onBack, onSaved }: Props) {
  const c = useCouleurs();
  return (
    <SwipeBack onSwipeBack={onBack}>
      <View style={{ flex: 1, backgroundColor: c.fond }}>
        <BarreEtat surFondClair={!c.sombre} />
        <AssistantSortie sortie={sortie} onFermer={onBack} onEnregistree={onSaved} />
      </View>
    </SwipeBack>
  );
}
