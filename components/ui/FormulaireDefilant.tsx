import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View, type HostInstance } from 'react-native';
import { MARGE, TOUCHE, creerStyles } from '../../theme';
import Texte from './Texte';

/** Vrai quand le clavier est ouvert. */
export function useClavier() {
  const [ouvert, setOuvert] = useState(false);
  useEffect(() => {
    const ios = Platform.OS === 'ios';
    const a = Keyboard.addListener(ios ? 'keyboardWillShow' : 'keyboardDidShow', () => setOuvert(true));
    const b = Keyboard.addListener(ios ? 'keyboardWillHide' : 'keyboardDidHide', () => setOuvert(false));
    return () => { a.remove(); b.remove(); };
  }, []);
  return ouvert;
}

const ContexteFormulaire = createContext<(champ: HostInstance | null) => void>(() => {});

/** À appeler quand un champ prend la main : le formulaire le remonte au-dessus du clavier. */
export const useMontrerChamp = () => useContext(ContexteFormulaire);

type Props = {
  children: React.ReactNode;
  /** Reste en haut, ne défile pas. */
  entete?: React.ReactNode;
  /** Reste en bas. Disparaît pendant la saisie, pour laisser la place à ce qu'on écrit. */
  pied?: React.ReactNode;
  /** Change de valeur quand la page doit repartir du haut. */
  page?: number | string;
};

/** Page de formulaire : le champ en cours de saisie reste toujours visible au-dessus du clavier. */
export default function FormulaireDefilant({ children, entete, pied, page }: Props) {
  const styles = useStyles();
  const clavier = useClavier();
  const defilement = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const contenu = useRef<React.ComponentRef<typeof View>>(null);
  const champ = useRef<HostInstance | null>(null);

  const remonter = useCallback(() => {
    if (!champ.current || !contenu.current) return;
    champ.current.measureLayout(
      contenu.current,
      // On garde le titre du champ visible juste au-dessus.
      (_x, y) => defilement.current?.scrollTo({ y: Math.max(0, y - 52), animated: true }),
      () => {},
    );
  }, []);

  // keyboardDidShow : la page a alors sa hauteur définitive (keyboardWillShow arrive trop tôt).
  useEffect(() => {
    const s = Keyboard.addListener('keyboardDidShow', remonter);
    return () => s.remove();
  }, [remonter]);

  const montrer = useCallback((c: HostInstance | null) => {
    champ.current = c;
    if (Keyboard.isVisible()) setTimeout(remonter, 60);
  }, [remonter]);

  useEffect(() => { defilement.current?.scrollTo({ y: 0, animated: false }); }, [page]);

  return (
    <ContexteFormulaire.Provider value={montrer}>
      <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        {entete}
        <ScrollView ref={defilement} style={{ flex: 1 }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive">
          <View ref={contenu} style={styles.contenu} collapsable={false}>{children}</View>
        </ScrollView>
        {clavier ? (
          <View style={styles.barre}>
            <Pressable style={styles.termine} onPress={() => Keyboard.dismiss()} accessibilityRole="button">
              <Texte variante="corpsFort">Terminé</Texte>
            </Pressable>
          </View>
        ) : pied}
      </KeyboardAvoidingView>
    </ContexteFormulaire.Provider>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  contenu: { paddingHorizontal: MARGE, paddingTop: 12, paddingBottom: 32, gap: 22 },
  barre: { alignItems: 'flex-end', borderTopWidth: 1, borderTopColor: c.filet, backgroundColor: c.fond },
  termine: { height: TOUCHE + 4, paddingHorizontal: MARGE, justifyContent: 'center' },
}));
