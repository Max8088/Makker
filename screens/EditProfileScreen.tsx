import React, { useState } from 'react';
import { ActivityIndicator, Alert, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatars';
import BarreEtat from '../components/BarreEtat';
import ChoixSports from '../components/ChoixSports';
import BarreTitre from '../components/ui/BarreTitre';
import Bouton from '../components/ui/Bouton';
import Champ from '../components/ui/Champ';
import FormulaireDefilant from '../components/ui/FormulaireDefilant';
import Icone from '../components/ui/Icone';
import Puce from '../components/ui/Puce';
import Texte from '../components/ui/Texte';
import { CRENEAUX, GENRES, changerAvatar, ecrireSports, lireCreneaux, lireSports, type Profil } from '../lib/profils';
import { avecDelai } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, creerStyles, useCouleurs } from '../theme';

type Props = { profil: Profil; onBack: () => void; onModifie: () => void };

export default function EditProfileScreen({ profil, onBack, onModifie }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  const [depart] = useState({
    prenom: profil.prenom ?? '', nom: profil.nom ?? '', ville: profil.ville ?? '', sports: lireSports(profil),
    genre: profil.genre ?? 'non_precise', creneaux: lireCreneaux(profil.creneaux),
  });
  const [p, setP] = useState(depart);
  const [photo, setPhoto] = useState(profil.avatar_url ?? null);
  const [envoiPhoto, setEnvoiPhoto] = useState(false);
  const [enCours, setEnCours] = useState(false);
  const modifie = JSON.stringify(p) !== JSON.stringify(depart);

  const changerPhoto = async () => {
    setEnvoiPhoto(true);
    try {
      const adresse = await changerAvatar(profil.id);
      if (adresse) {
        setPhoto(adresse);
        onModifie();
      }
    } catch (e) {
      console.error('Erreur photo de profil:', e);
      Alert.alert('Photo non enregistrée', 'Vérifie ta connexion et réessaie.');
    } finally {
      setEnvoiPhoto(false);
    }
  };

  const enregistrer = async () => {
    if (!p.prenom.trim()) {
      Alert.alert('Il manque ton prénom', 'C’est le nom que les autres voient.');
      return;
    }
    if (p.sports.length === 0) {
      Alert.alert('Il manque ton sport', 'Choisis-en au moins un.');
      return;
    }
    setEnCours(true);
    try {
      const { sports, ...reste } = p;
      const { error } = await avecDelai(Promise.resolve(supabase.from('profiles').update({
        ...reste, ...ecrireSports(sports), prenom: p.prenom.trim(), nom: p.nom.trim(), ville: p.ville.trim(), creneaux: JSON.stringify(p.creneaux),
      }).eq('id', profil.id)));
      if (error) throw error;
      onModifie();
      onBack();
    } catch (e) {
      console.error('Erreur enregistrement du profil:', e);
      setEnCours(false);
      Alert.alert('Profil non enregistré', 'Vérifie ta connexion et réessaie.');
    }
  };

  const fermer = () => {
    if (!modifie) { onBack(); return; }
    Alert.alert('Quitter sans enregistrer ?', 'Tes changements seront perdus.', [
      { text: 'Rester', style: 'cancel' },
      { text: 'Quitter', style: 'destructive', onPress: onBack },
    ]);
  };

  const choix = (titre: string, liste: Record<string, string>, actif: (id: string) => boolean, choisir: (id: string) => void, aide?: string) => (
    <View style={styles.bloc}>
      <Texte variante="corpsFort">{titre}</Texte>
      {aide && <Texte variante="detail" couleur="texteDoux">{aide}</Texte>}
      <View style={styles.puces}>
        {Object.entries(liste).map(([id, nom]) => (
          <Puce key={id} titre={nom} active={actif(id)} onPress={() => choisir(id)} />
        ))}
      </View>
    </View>
  );

  return (
    <>
      <BarreEtat surFondClair={!c.sombre} />
      <FormulaireDefilant
        entete={<BarreTitre titre="Mon profil" icone="x" onRetour={fermer} />}
        pied={(
          <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
            <Bouton titre="Enregistrer" desactive={!modifie} enCours={enCours} onPress={enregistrer} />
          </View>
        )}
      >
        <Pressable style={styles.photo} onPress={changerPhoto} disabled={envoiPhoto} accessibilityRole="button" accessibilityLabel="Changer ma photo">
          <Avatar personne={{ id: profil.id, prenom: p.prenom, avatar_url: photo }} taille={96} />
          <View style={styles.photoTexte}>
            {envoiPhoto ? <ActivityIndicator color={c.texte} /> : <Icone nom="camera" taille={22} />}
            <Texte variante="corpsFort">{envoiPhoto ? 'Envoi de la photo' : 'Changer ma photo'}</Texte>
          </View>
        </Pressable>

        <View style={styles.bloc}>
          <Texte variante="corpsFort">Prénom</Texte>
          <Champ value={p.prenom} onChangeText={prenom => setP({ ...p, prenom })} autoComplete="given-name" maxLength={30} returnKeyType="done" />
        </View>
        <View style={styles.bloc}>
          <Texte variante="corpsFort">Nom</Texte>
          <Champ value={p.nom} onChangeText={nom => setP({ ...p, nom })} autoComplete="family-name" maxLength={40} returnKeyType="done" />
        </View>
        <View style={styles.bloc}>
          <Texte variante="corpsFort">Ville</Texte>
          <Champ icone="map-pin" value={p.ville} onChangeText={ville => setP({ ...p, ville })} placeholder="Lyon" maxLength={40} returnKeyType="done" />
        </View>

        <View style={styles.bloc}>
          <Texte variante="corpsFort">Tes sports</Texte>
          <Texte variante="detail" couleur="texteDoux">Le premier choisi est ton sport principal.</Texte>
          <ChoixSports sports={p.sports} onChange={sports => setP({ ...p, sports })} />
        </View>
        {choix('Quand sors-tu ?', CRENEAUX, id => p.creneaux.includes(id), id => setP({
          ...p, creneaux: Object.keys(CRENEAUX).filter(x => (x === id ? !p.creneaux.includes(x) : p.creneaux.includes(x))),
        }))}
        {choix('Genre', GENRES, id => p.genre === id, id => setP({ ...p, genre: id }), 'Sert aux sorties réservées aux femmes ou aux hommes.')}
      </FormulaireDefilant>
    </>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  bloc: { gap: 10 },
  puces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  photo: { flexDirection: 'row', alignItems: 'center', gap: 18 },
  photoTexte: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pied: { paddingHorizontal: MARGE, paddingTop: 12, backgroundColor: c.fond, borderTopWidth: 1, borderTopColor: c.filet },
}));
