import { useEffect } from 'react';

let ouverte: string | null = null;

/** Vrai si cette conversation est à l'écran : identifiant d'une sortie, ou d'une personne en privé. */
export const estOuverte = (id: unknown) => typeof id === 'string' && id === ouverte;

/** À appeler dans un écran de conversation, tant qu'il est affiché. */
export function useConversationOuverte(id: string) {
  useEffect(() => {
    ouverte = id;
    return () => { if (ouverte === id) ouverte = null; };
  }, [id]);
}
