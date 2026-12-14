import React, { createContext, useContext, useMemo, useState } from 'react';
import { AMBIANCE_PAR_DEFAUT, COULEURS, type Ambiance, type Couleurs } from './couleurs';

export { COULEURS, MARQUE, type Ambiance, type Couleurs } from './couleurs';
export { POLICES, TYPO, type Variante } from './typo';
export { ESPACES, MARGE, RAYONS, TOUCHE } from './mesures';

const ORDRE: Ambiance[] = ['nuit', 'nuitClaire', 'jour'];

type Contexte = { ambiance: Ambiance; changerAmbiance: () => void };
const ContexteAmbiance = createContext<Contexte>({ ambiance: AMBIANCE_PAR_DEFAUT, changerAmbiance: () => {} });

export function FournisseurTheme({ children }: { children: React.ReactNode }) {
  const [ambiance, setAmbiance] = useState<Ambiance>(AMBIANCE_PAR_DEFAUT);
  const valeur = useMemo(() => ({
    ambiance,
    changerAmbiance: () => setAmbiance(a => ORDRE[(ORDRE.indexOf(a) + 1) % ORDRE.length]),
  }), [ambiance]);
  return <ContexteAmbiance.Provider value={valeur}>{children}</ContexteAmbiance.Provider>;
}

export const useAmbiance = () => useContext(ContexteAmbiance);

export const useCouleurs = (): Couleurs => COULEURS[useAmbiance().ambiance];

/**
 * Crée des styles qui suivent l'ambiance.
 * Usage : `const useStyles = creerStyles(c => StyleSheet.create({ boite: { backgroundColor: c.fond } }))`,
 * puis `const styles = useStyles()` dans le composant.
 */
export function creerStyles<T>(fabrique: (c: Couleurs) => T) {
  const memo: Partial<Record<Ambiance, T>> = {};
  return (): T => {
    const { ambiance } = useAmbiance();
    return (memo[ambiance] ??= fabrique(COULEURS[ambiance]));
  };
}
