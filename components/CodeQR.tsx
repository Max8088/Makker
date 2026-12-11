import React, { useMemo } from 'react';
import { PixelRatio, View } from 'react-native';
import qrcode from 'qrcode-generator';
import { MARQUE } from '../theme';

/** QR code navy sur blanc, dans un carré de `taille` au plus. Dessiné avec de simples vues : rien à installer dans l'app. */
export default function CodeQR({ texte, taille }: { texte: string; taille: number }) {
  const { traits, n } = useMemo(() => {
    const q = qrcode(0, 'M');
    q.addData(texte);
    q.make();
    const n = q.getModuleCount();
    // Les carrés noirs qui se suivent sur une ligne forment un seul trait : trois fois moins de vues à afficher.
    const traits: { x: number; y: number; l: number }[] = [];
    for (let y = 0; y < n; y++) {
      for (let x = 0; x < n; x++) {
        if (!q.isDark(y, x)) continue;
        const debut = x;
        while (x + 1 < n && q.isDark(y, x + 1)) x++;
        traits.push({ x: debut, y, l: x - debut + 1 });
      }
    }
    return { traits, n };
  }, [texte]);

  // Un nombre entier de pixels par carré : sans ça, de fins traits blancs apparaissent entre les lignes.
  const densite = PixelRatio.get();
  const carre = Math.max(1, Math.floor((taille / (n + 6)) * densite)) / densite;
  const marge = carre * 3;
  const cote = carre * (n + 6);

  return (
    <View
      style={{ width: cote, height: cote, borderRadius: cote * 0.08, backgroundColor: MARQUE.blanc }}
      accessible accessibilityRole="image" accessibilityLabel="QR code de la sortie"
    >
      {traits.map(t => (
        <View key={`${t.x}-${t.y}`} style={{ position: 'absolute', left: marge + t.x * carre, top: marge + t.y * carre, width: t.l * carre, height: carre, backgroundColor: MARQUE.navy }} />
      ))}
    </View>
  );
}
