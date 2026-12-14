import React, { useEffect, useRef, useState } from 'react';
import { Alert, Platform, StyleSheet, View } from 'react-native';
import Constants from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import BarreEtat from '../components/BarreEtat';
import SwipeBack from '../components/SwipeBack';
import BarreTitre from '../components/ui/BarreTitre';
import Bouton from '../components/ui/Bouton';
import Champ from '../components/ui/Champ';
import FormulaireDefilant from '../components/ui/FormulaireDefilant';
import Texte from '../components/ui/Texte';
import { avecDelai } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, creerStyles, useCouleurs } from '../theme';

const LONGUEUR_MAX = 2000;

/** Un mot à l'équipe : il arrive dans la table `feedback`, que seuls les admins lisent. */
export default function AvisScreen({ onBack }: { onBack: () => void }) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  const [message, setMessage] = useState('');
  const [enCours, setEnCours] = useState(false);

  const monte = useRef(true);
  useEffect(() => () => { monte.current = false; }, []);

  const envoyer = async () => {
    const texte = message.trim();
    if (!texte || enCours) return;
    setEnCours(true);
    try {
      const { error } = await avecDelai(Promise.resolve(supabase.from('feedback').insert({
        message: texte.slice(0, LONGUEUR_MAX),
        version: Constants.expoConfig?.version ?? null,
        plateforme: Platform.OS === 'ios' || Platform.OS === 'android' ? Platform.OS : 'web',
      })));
      if (error) throw error;
      Alert.alert('Merci !', 'Ton avis est bien arrivé. On le lit avec attention.');
      onBack();
    } catch (e) {
      console.error('Erreur envoi de l’avis:', e);
      Alert.alert('Avis non envoyé', 'Vérifie ta connexion et réessaie.');
    } finally {
      if (monte.current) setEnCours(false);
    }
  };

  return (
    <View style={styles.cadre}>
      <BarreEtat surFondClair={!c.sombre} />
      <SwipeBack onSwipeBack={onBack}>
        <View style={styles.page}>
          <FormulaireDefilant
            entete={<BarreTitre titre="Donner mon avis" onRetour={onBack} />}
            pied={(
              <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
                <Bouton titre="Envoyer" icone="paper-plane-right" desactive={!message.trim()} enCours={enCours} onPress={envoyer} />
              </View>
            )}
          >
            <Texte variante="corps" couleur="texteDoux">
              Une idée, un bug, une sortie qui manque près de chez toi ? Dis-nous tout : on lit chaque message.
            </Texte>
            <Champ
              value={message} onChangeText={setMessage} multiline maxLength={LONGUEUR_MAX} autoFocus
              placeholder="Ce que tu aimes, ce qui te manque…" accessibilityLabel="Ton avis" style={styles.champ}
            />
          </FormulaireDefilant>
        </View>
      </SwipeBack>
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  // Transparent : pendant le glissement de retour, on voit la page d'en dessous.
  cadre: { flex: 1 },
  page: { flex: 1, backgroundColor: c.fond },
  champ: { minHeight: 180 },
  pied: { paddingHorizontal: MARGE, paddingTop: 12, backgroundColor: c.fond, borderTopWidth: 1, borderTopColor: c.filet },
}));
