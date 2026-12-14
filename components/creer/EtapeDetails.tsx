import React from 'react';
import { StyleSheet, View } from 'react-native';
import { DUREE, PAS, calculee, estVelo, regler, texteAllure, texteDuree, titrePropose, type Brouillon, type Lie } from '../../lib/brouillon';
import { creerStyles } from '../../theme';
import ChoixNiveau from '../ChoixNiveau';
import Champ from '../ui/Champ';
import Compteur from '../ui/Compteur';
import Puce from '../ui/Puce';
import Texte from '../ui/Texte';

type Props = { b: Brouillon; changer: (b: Brouillon) => void };

const OUVERT_A = [{ id: 'mixte', nom: 'Tout le monde' }, { id: 'femmes', nom: 'Femmes' }, { id: 'hommes', nom: 'Hommes' }];

/** Étape 3 : le niveau, la distance et les places. Tout est déjà rempli, il n'y a qu'à ajuster. */
export default function EtapeDetails({ b, changer }: Props) {
  const styles = useStyles();
  const pas = PAS[b.sport];
  const calc = calculee(b);
  const note = (x: Lie) => (x === calc ? 'calculée' : undefined);
  return (
    <View style={styles.page}>
      <Texte variante="titre" accessibilityRole="header">Pour quel niveau ?</Texte>
      <ChoixNiveau sport={b.sport} valeur={b.niveau} onChange={niveau => changer({ ...b, niveau })} />

      <View style={styles.bloc}>
        <Compteur libelle="Distance" note={note('distance')} valeur={b.distance} pas={pas.distance} min={1} max={400} unite="km" onChange={v => changer(regler(b, 'distance', v))} />
        <Compteur libelle="Durée" note={note('duree')} valeur={b.duree} pas={DUREE.pas} min={DUREE.min} max={DUREE.max} texte={texteDuree(b.duree)} onChange={v => changer(regler(b, 'duree', v))} />
        <Compteur
          libelle={estVelo(b.sport) ? 'Vitesse' : 'Allure'} note={note('allure')} valeur={b.allure} pas={pas.allure} min={pas.allureMin} max={pas.allureMax}
          texte={texteAllure(b)} onChange={v => changer(regler(b, 'allure', v))}
        />
        <Texte variante="petit" couleur="texteDoux" style={styles.aide}>Règles-en deux, la troisième se calcule.</Texte>
        <Compteur libelle="Dénivelé" valeur={b.denivele} pas={50} min={0} max={9000} unite="m" onChange={denivele => changer({ ...b, denivele })} />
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

const useStyles = creerStyles(() => StyleSheet.create({
  page: { gap: 12 },
  suite: { marginTop: 14 },
  bloc: { marginTop: 8 },
  aide: { marginTop: 2, marginBottom: 6 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
}));
