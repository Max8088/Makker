import React, { useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { POLICES, RAYONS, TOUCHE, creerStyles, useCouleurs } from '../../theme';
import { useMontrerChamp } from './FormulaireDefilant';
import Icone from './Icone';
import Texte from './Texte';

type Props = {
  libelle: string;
  valeur: number;
  pas: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  /** Texte affiché (« 6’00/km »). Sans lui, la valeur peut être saisie au clavier, suivie de l'unité. */
  texte?: string;
  unite?: string;
  /** Petite précision sous le libellé (« calculée »). */
  note?: string;
};

/** Une valeur avec − et +. Un appui long fait défiler. */
export default function Compteur({ libelle, valeur, pas, min, max, onChange, texte, unite, note }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const actuelle = useRef(valeur);
  actuelle.current = valeur;
  const minuterie = useRef<ReturnType<typeof setInterval> | null>(null);
  const [saisie, setSaisie] = useState<string | null>(null);
  const ligne = useRef<React.ComponentRef<typeof View>>(null);
  const montrer = useMontrerChamp();

  const bouger = (sens: 1 | -1) => {
    const v = actuelle.current;
    // Le premier appui ramène sur un multiple du pas : 33 km devient 35, puis 40.
    const suivante = sens > 0 ? Math.floor(v / pas) * pas + pas : Math.ceil(v / pas) * pas - pas;
    onChange(Math.min(max, Math.max(min, suivante)));
  };
  const arreter = () => { if (minuterie.current) clearInterval(minuterie.current); minuterie.current = null; };
  useEffect(() => arreter, []);

  const bouton = (sens: 1 | -1) => {
    const bloque = sens > 0 ? valeur >= max : valeur <= min;
    return (
      <Pressable
        style={({ pressed }) => [styles.bouton, (pressed || bloque) && { opacity: 0.5 }]}
        disabled={bloque} onPress={() => bouger(sens)} onPressOut={arreter}
        onLongPress={() => { arreter(); minuterie.current = setInterval(() => bouger(sens), 110); }}
        accessibilityRole="button" accessibilityLabel={`${sens > 0 ? 'Augmenter' : 'Diminuer'} : ${libelle.toLowerCase()}`}
      >
        <Icone nom={sens > 0 ? 'plus' : 'minus'} taille={20} poids="gras" />
      </Pressable>
    );
  };

  return (
    <View ref={ligne} collapsable={false} style={styles.ligne}>
      <View style={{ flex: 1 }}>
        <Texte variante="nom">{libelle}</Texte>
        {note && <Texte variante="petit" couleur="texteDoux">{note}</Texte>}
      </View>
      {bouton(-1)}
      <View style={styles.valeur}>
        {texte !== undefined ? <Texte variante="sousTitre" numberOfLines={1} adjustsFontSizeToFit>{texte}</Texte> : (
          <>
            <TextInput
              value={saisie ?? String(valeur)} keyboardType="number-pad" selectTextOnFocus maxLength={4} maxFontSizeMultiplier={1.2}
              keyboardAppearance={c.sombre ? 'dark' : 'light'} selectionColor={c.accent} accessibilityLabel={libelle}
              onChangeText={t => {
                const n = t.replace(/\D/g, '');
                setSaisie(n);
                onChange(Math.min(max, Number(n) || 0));
              }}
              onFocus={() => montrer(ligne.current)}
              onBlur={() => {
                if (saisie !== null) onChange(Math.min(max, Math.max(min, Number(saisie) || 0)));
                setSaisie(null);
              }}
              style={[styles.saisie, { width: 8 + 13 * Math.max(1, (saisie ?? String(valeur)).length) }]}
            />
            {unite && <Texte variante="detail" couleur="texteDoux">{unite}</Texte>}
          </>
        )}
      </View>
      {bouton(1)}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  ligne: { flexDirection: 'row', alignItems: 'center', minHeight: 60, gap: 2 },
  bouton: { width: TOUCHE, height: TOUCHE, borderRadius: RAYONS.rond, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  valeur: { width: 104, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center', gap: 4 },
  saisie: { fontFamily: POLICES.titre, fontSize: 21, color: c.texte, padding: 0, textAlign: 'center' },
}));
