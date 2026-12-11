import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { PAS, estVelo, texteAllure, titrePropose, type Brouillon } from '../../lib/brouillon';
import { NIVEAUX } from '../../lib/sorties';
import { RAYONS, creerStyles, useCouleurs } from '../../theme';
import Champ from '../ui/Champ';
import Compteur from '../ui/Compteur';
import Puce from '../ui/Puce';
import Texte from '../ui/Texte';

type Props = { b: Brouillon; changer: (b: Brouillon) => void };

const OUVERT_A = [{ id: 'mixte', nom: 'Tout le monde' }, { id: 'femmes', nom: 'Femmes' }, { id: 'hommes', nom: 'Hommes' }];

/** Étape 3 : le niveau, la distance et les places. Tout est déjà rempli, il n'y a qu'à ajuster. */
export default function EtapeDetails({ b, changer }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const pas = PAS[b.sport];
  return (
    <View style={styles.page}>
      <Texte variante="titre" accessibilityRole="header">Pour quel niveau ?</Texte>
      <View style={styles.niveaux}>
        {Object.entries(NIVEAUX).map(([id, n]) => {
          const actif = b.niveau === id;
          return (
            <Pressable
              key={id} style={[styles.niveau, actif && styles.niveauActif]} onPress={() => changer({ ...b, niveau: id })}
              accessibilityRole="button" accessibilityState={{ selected: actif }}
            >
              <View style={styles.barres}>
                {[1, 2, 3].map(r => <View key={r} style={{ width: 6, height: 6 + r * 5, borderRadius: 2, backgroundColor: actif ? c.surAccent : c.texte, opacity: r <= n.rang ? 1 : 0.3 }} />)}
              </View>
              <Texte variante="petit" maxFontSizeMultiplier={1} numberOfLines={1} style={{ color: actif ? c.surAccent : c.texte }}>{n.nom}</Texte>
            </Pressable>
          );
        })}
      </View>

      <View style={styles.bloc}>
        <Compteur libelle="Distance" valeur={b.distance} pas={pas.distance} min={1} max={400} unite="km" onChange={distance => changer({ ...b, distance })} />
        <Compteur libelle="Dénivelé" valeur={b.denivele} pas={50} min={0} max={9000} unite="m" onChange={denivele => changer({ ...b, denivele })} />
        <Compteur
          libelle={estVelo(b.sport) ? 'Vitesse' : 'Allure'} valeur={b.allure} pas={pas.allure} min={pas.allureMin} max={pas.allureMax}
          texte={texteAllure(b)} onChange={allure => changer({ ...b, allure })}
        />
        <Compteur libelle="Places, toi compris" valeur={b.places} pas={1} min={2} max={20} texte={String(b.places)} onChange={places => changer({ ...b, places })} />
      </View>

      <Texte variante="corpsFort" style={styles.suite}>Ouvert à</Texte>
      <View style={styles.puces}>
        {OUVERT_A.map(x => <Puce key={x.id} titre={x.nom} active={b.genre === x.id} onPress={() => changer({ ...b, genre: x.id })} />)}
      </View>

      <Texte variante="corpsFort" style={styles.suite}>Nom de la sortie</Texte>
      <Champ value={b.titre} placeholder={titrePropose(b)} onChangeText={titre => changer({ ...b, titre })} onEffacer={() => changer({ ...b, titre: '' })} maxLength={60} returnKeyType="done" />

      <Texte variante="corpsFort" style={styles.suite}>Un mot pour le groupe, si tu veux</Texte>
      <Champ value={b.description} placeholder="Le rythme, la pause café, ce qu’il faut prévoir" onChangeText={description => changer({ ...b, description })} multiline maxLength={500} />
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { gap: 12 },
  suite: { marginTop: 14 },
  niveaux: { flexDirection: 'row', gap: 8 },
  niveau: { flex: 1, height: 84, borderRadius: RAYONS.bouton, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', gap: 9 },
  niveauActif: { backgroundColor: c.accent },
  barres: { flexDirection: 'row', alignItems: 'flex-end', gap: 3, height: 22 },
  bloc: { marginTop: 8 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
