import React, { useEffect } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { BottomTabBarProps } from '@react-navigation/bottom-tabs';
import { useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MARQUE, creerStyles, useCouleurs } from '../theme';
import type { NomIcone } from '../theme/icones';
import Icone from './ui/Icone';
import Texte from './ui/Texte';

const ICONES_ONGLETS: Record<string, NomIcone> = {
  Feed: 'list-bullets', Map: 'map-trifold', Create: 'plus', Messages: 'chat-circle', Profile: 'user',
};

/** Écrans déjà refaits : la barre flotte par-dessus. Les autres gardent leur place au-dessus d'elle. */
const ECRANS_REFAITS = new Set(['Feed', 'Messages', 'Profile']);

const HAUTEUR = 66;
const basDeBarre = (encoche: number) => (encoche > 0 ? Math.max(encoche - 8, 12) : 12);

/** Place à laisser en bas d'un écran pour que la barre flottante ne cache rien. */
export function usePlaceBarre() {
  return HAUTEUR + basDeBarre(useSafeAreaInsets().bottom) + 16;
}

// Plusieurs écrans empilés peuvent masquer la barre (un chat, puis la fiche ouverte depuis ce chat) :
// elle revient quand le dernier se ferme.
const masques = new Map<string, number>();

/** Masque la barre tant que le composant est affiché (fiche d'une sortie, conversation…). */
export function useBarreMasquee() {
  const navigation = useNavigation();
  const { key } = useRoute();
  useEffect(() => {
    masques.set(key, (masques.get(key) ?? 0) + 1);
    navigation.setOptions({ tabBarStyle: { display: 'none' } });
    return () => {
      const reste = (masques.get(key) ?? 1) - 1;
      masques.set(key, reste);
      if (reste === 0) navigation.setOptions({ tabBarStyle: undefined });
    };
  }, [navigation, key]);
}

/** Barre d'onglets flottante. */
export default function BarreOnglets({ state, descriptors, navigation }: BottomTabBarProps) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = basDeBarre(useSafeAreaInsets().bottom);
  const ecran = state.routes[state.index];
  const style = StyleSheet.flatten(descriptors[ecran.key].options.tabBarStyle) as { display?: string } | undefined;

  if (style?.display === 'none') return null;
  const flottante = ECRANS_REFAITS.has(ecran.name);

  return (
    <View
      pointerEvents="box-none"
      style={flottante ? [styles.flottante, { bottom: bas }] : [styles.posee, { paddingBottom: bas }]}
    >
      <View style={styles.barre}>
        {state.routes.map((route, i) => {
          const options = descriptors[route.key].options;
          const actif = state.index === i;
          const libelle = typeof options.tabBarLabel === 'string' ? options.tabBarLabel : route.name;
          const badge = Number(options.tabBarBadge) || 0;
          const creer = route.name === 'Create';

          const onPress = () => {
            const e = navigation.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
            if (!actif && !e.defaultPrevented) navigation.navigate(route.name, route.params);
          };

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              accessibilityRole="button"
              accessibilityState={{ selected: actif }}
              accessibilityLabel={badge > 0 ? `${libelle}, ${badge} non lus` : libelle}
              style={({ pressed }) => [
                creer ? styles.creer : styles.onglet,
                !creer && actif && styles.ongletActif,
                pressed && { opacity: 0.75 },
              ]}
            >
              <Icone
                nom={ICONES_ONGLETS[route.name]}
                taille={creer ? 26 : 24}
                poids={creer || actif ? 'gras' : 'trait'}
                couleur={creer ? MARQUE.blanc : actif ? c.barreTexteActif : c.barreTexte}
              />
              {!creer && (
                <Texte variante="onglet" maxFontSizeMultiplier={1} numberOfLines={1} couleur={actif ? 'barreTexteActif' : 'barreTexte'}>
                  {libelle}
                </Texte>
              )}
              {badge > 0 && (
                <View style={styles.badge}>
                  <Texte variante="onglet" maxFontSizeMultiplier={1} style={styles.badgeTexte}>{badge > 9 ? '9+' : badge}</Texte>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  flottante: { position: 'absolute', left: 16, right: 16 },
  posee: { paddingHorizontal: 16, paddingTop: 8, backgroundColor: c.fond },
  barre: {
    height: HAUTEUR, borderRadius: HAUTEUR / 2, flexDirection: 'row', alignItems: 'center',
    justifyContent: 'space-between', paddingHorizontal: 6,
    backgroundColor: c.barre, borderWidth: 1, borderColor: c.barreFilet,
    shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 14, shadowOffset: { width: 0, height: 6 }, elevation: 10,
  },
  onglet: { flex: 1, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center', gap: 2 },
  ongletActif: { backgroundColor: c.barreActif },
  creer: {
    width: 52, height: 52, borderRadius: 26, marginHorizontal: 4,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent,
  },
  badge: {
    position: 'absolute', top: 3, left: '56%', minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4,
    alignItems: 'center', justifyContent: 'center', backgroundColor: c.accent, borderWidth: 1.5, borderColor: c.barre,
  },
  badgeTexte: { color: MARQUE.blanc, lineHeight: 14 },
}));
