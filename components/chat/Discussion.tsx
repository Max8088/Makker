import React, { useMemo, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { SYSTEME, formatMedia, heureMessage, jourMessage, ponctuation, texteSysteme, type MessageChat, type TypeMedia } from '../../lib/messagerie';
import type { Personne } from '../../lib/sorties';
import { MARGE, MARQUE, POLICES, RAYONS, TOUCHE, creerStyles, useCouleurs } from '../../theme';
import { Avatar } from '../Avatars';
import { useClavier } from '../ui/FormulaireDefilant';
import Icone from '../ui/Icone';
import Texte from '../ui/Texte';

type Props = {
  /** Barre du haut et carte épinglée. */
  entete: React.ReactNode;
  /** Du plus ancien au plus récent. */
  messages: MessageChat[];
  chargement: boolean;
  moi: string | null;
  personnes: Record<string, Personne>;
  /** Faux dans une conversation privée : il n'y a qu'une personne en face. */
  groupe?: boolean;
  invitation: string;
  envoiMedia: boolean;
  onEnvoyer: (texte: string) => void;
  onMedia: (uri: string, type: TypeMedia) => void;
  onSupprimer: (m: MessageChat) => void;
  onSignaler?: (m: MessageChat) => void;
  onProfil: (id: string) => void;
};

const CINQ_MINUTES = 5 * 60 * 1000;
const suite = (a: MessageChat | undefined, b: MessageChat) =>
  !!a && a.auteur === b.auteur && new Date(b.created_at).getTime() - new Date(a.created_at).getTime() < CINQ_MINUTES
  && jourMessage(a.created_at) === jourMessage(b.created_at);

/** Le fil d'une conversation et sa barre de saisie. Sert aux groupes comme aux messages privés. */
export default function Discussion(p: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  const clavier = useClavier();
  const [texte, setTexte] = useState('');
  const [agrandie, setAgrandie] = useState<string | null>(null);

  // La liste est inversée : le dernier message reste collé en bas, même quand le clavier s'ouvre.
  const inverses = useMemo(() => [...p.messages].reverse(), [p.messages]);

  const envoyer = () => {
    const t = texte.trim();
    if (!t) return;
    setTexte('');
    p.onEnvoyer(t);
  };

  const choisir = async (type: TypeMedia, source: 'galerie' | 'appareil') => {
    try {
      const droit = source === 'appareil' ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (droit.status !== 'granted') {
        Alert.alert('Accès refusé', `Autorise l’accès ${source === 'appareil' ? 'à l’appareil photo' : 'à tes photos'} dans les réglages de l’iPhone.`);
        return;
      }
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: type === 'image' ? ['images'] : ['videos'], quality: 0.8, videoMaxDuration: 60 };
      const r = source === 'appareil' ? await ImagePicker.launchCameraAsync(options) : await ImagePicker.launchImageLibraryAsync(options);
      if (!r.canceled && r.assets[0]) p.onMedia(r.assets[0].uri, type);
    } catch (e) {
      console.error('Erreur choix du média:', e);
    }
  };

  const ajouterMedia = () => Alert.alert('Partager', undefined, [
    { text: 'Photo de ma galerie', onPress: () => choisir('image', 'galerie') },
    { text: 'Prendre une photo', onPress: () => choisir('image', 'appareil') },
    { text: 'Vidéo de ma galerie', onPress: () => choisir('video', 'galerie') },
    { text: 'Annuler', style: 'cancel' },
  ]);

  const telecharger = async (m: MessageChat) => {
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Accès refusé', 'Autorise l’accès à tes photos dans les réglages de l’iPhone.');
        return;
      }
      const fichier = new File(Paths.cache, `makker_${Date.now()}.${formatMedia(m.media_url!, m.media_type!).ext}`);
      await MediaLibrary.Asset.create((await File.downloadFileAsync(m.media_url!, fichier)).uri);
      Alert.alert(m.media_type === 'video' ? 'Vidéo enregistrée' : 'Photo enregistrée', 'Elle est dans ta galerie.');
    } catch (e) {
      console.error('Erreur téléchargement:', e);
      Alert.alert('Enregistrement impossible', 'Vérifie ta connexion et réessaie.');
    }
  };

  const menu = (m: MessageChat) => {
    if (m.id.startsWith('temp-') || m.deleted) return;
    const mien = m.auteur === p.moi;
    Alert.alert(m.media_type ? (m.media_type === 'video' ? 'Vidéo' : 'Photo') : 'Message', undefined, [
      ...(m.media_url ? [{ text: 'Enregistrer dans ma galerie', onPress: () => telecharger(m) }] : []),
      ...(mien ? [{ text: 'Supprimer', style: 'destructive' as const, onPress: () => p.onSupprimer(m) }] : [
        { text: 'Voir le profil', onPress: () => p.onProfil(m.auteur) },
        ...(p.onSignaler ? [{ text: 'Signaler', style: 'destructive' as const, onPress: () => p.onSignaler!(m) }] : []),
      ]),
      { text: 'Annuler', style: 'cancel' as const },
    ]);
  };

  const bulle = (m: MessageChat, mien: boolean, colle: boolean) => {
    if (m.deleted) {
      return (
        <View style={[styles.bulle, styles.supprime]}>
          <Icone nom="prohibit" taille={17} couleur={c.texteDoux} />
          <Texte variante="detail" couleur="texteDoux">Message supprimé</Texte>
        </View>
      );
    }
    if (m.media_url && m.media_type === 'image') {
      return (
        <Pressable onPress={() => setAgrandie(m.media_url!)} onLongPress={() => menu(m)} accessibilityRole="imagebutton" accessibilityLabel="Photo. Toucher pour agrandir.">
          <Image source={{ uri: m.media_url }} style={styles.photo} resizeMode="cover" />
        </Pressable>
      );
    }
    return (
      <Pressable
        onLongPress={() => menu(m)}
        style={[styles.bulle, mien ? styles.mienne : styles.autre, colle && (mien ? styles.mienneSuite : styles.autreSuite), m.id.startsWith('temp-') && { opacity: 0.6 }]}
      >
        {m.media_type === 'video' && <Icone nom="video-camera" taille={20} couleur={mien ? c.surAccent : c.texte} />}
        <Texte style={{ color: mien ? c.surAccent : c.texte, flexShrink: 1 }}>{m.media_type === 'video' ? 'Vidéo : appui long pour l’enregistrer' : ponctuation(m.contenu)}</Texte>
      </Pressable>
    );
  };

  const ligne = ({ item: m, index }: { item: MessageChat; index: number }) => {
    const precedent = inverses[index + 1];
    const suivant = inverses[index - 1];
    const nouveauJour = !precedent || jourMessage(precedent.created_at) !== jourMessage(m.created_at);
    const separateur = nouveauJour && <Texte variante="petit" couleur="texteDoux" style={styles.jour}>{jourMessage(m.created_at)}</Texte>;

    if (m.auteur === SYSTEME) {
      return <View>{separateur}<Texte variante="detail" couleur="texteDoux" style={styles.systeme}>{ponctuation(texteSysteme(m.contenu))}</Texte></View>;
    }

    const mien = m.auteur === p.moi;
    const colle = suite(precedent, m);
    const dernierDuGroupe = !suivant || !suite(m, suivant);
    const auteur = p.personnes[m.auteur] ?? { id: m.auteur, prenom: '' };
    const legende = [p.groupe && !mien && auteur.prenom, heureMessage(m.created_at)].filter(Boolean).join(', ');

    return (
      <View>
        {separateur}
        <View style={[styles.ligne, mien && styles.ligneMienne, { marginTop: colle ? 3 : 14 }]}>
          {!mien && p.groupe && (
            <Pressable style={styles.visage} onPress={() => p.onProfil(m.auteur)} disabled={!dernierDuGroupe} accessibilityRole="button" accessibilityLabel={`Voir le profil de ${auteur.prenom}`}>
              {dernierDuGroupe && <Avatar personne={auteur} taille={32} />}
            </Pressable>
          )}
          <View style={[styles.colonne, mien && { alignItems: 'flex-end' }]}>
            {!colle && <Texte variante="petit" couleur="texteDoux" style={styles.legende}>{legende}</Texte>}
            {bulle(m, mien, colle)}
          </View>
        </View>
      </View>
    );
  };

  return (
    <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      {p.entete}
      {p.messages.length === 0 ? (
        <View style={styles.vide}>
          {p.chargement ? <ActivityIndicator color={c.texteDoux} /> : <Texte couleur="texteDoux" style={{ textAlign: 'center' }}>{p.invitation}</Texte>}
        </View>
      ) : (
        <FlatList
          inverted data={inverses} keyExtractor={m => m.id} renderItem={ligne} style={{ flex: 1 }}
          contentContainerStyle={styles.fil} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" showsVerticalScrollIndicator={false}
        />
      )}

      <View style={[styles.saisie, { paddingBottom: clavier ? 10 : Math.max(bas, 12) }]}>
        <Pressable style={styles.rond} onPress={ajouterMedia} disabled={p.envoiMedia} accessibilityRole="button" accessibilityLabel="Partager une photo ou une vidéo">
          {p.envoiMedia ? <ActivityIndicator color={c.texte} /> : <Icone nom="image" taille={24} />}
        </Pressable>
        <TextInput
          value={texte} onChangeText={setTexte} placeholder="Ton message" placeholderTextColor={c.texteDoux} multiline maxLength={2000}
          selectionColor={c.accent} keyboardAppearance={c.sombre ? 'dark' : 'light'} maxFontSizeMultiplier={1.3} style={styles.champ}
        />
        <Pressable style={[styles.rond, styles.envoyer, !texte.trim() && { opacity: 0.4 }]} onPress={envoyer} disabled={!texte.trim()} accessibilityRole="button" accessibilityLabel="Envoyer">
          <Icone nom="paper-plane-right" taille={23} poids="plein" couleur={c.surAccent} />
        </Pressable>
      </View>

      <Modal visible={!!agrandie} transparent animationType="fade" onRequestClose={() => setAgrandie(null)}>
        <Pressable style={styles.loupe} onPress={() => setAgrandie(null)} accessibilityRole="button" accessibilityLabel="Fermer la photo">
          {agrandie && <Image source={{ uri: agrandie }} style={styles.grande} resizeMode="contain" />}
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  vide: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40 },
  fil: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  jour: { textAlign: 'center', marginTop: 22, marginBottom: 4 },
  systeme: { textAlign: 'center', marginTop: 16, paddingHorizontal: 24 },
  ligne: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, paddingRight: 44 },
  ligneMienne: { justifyContent: 'flex-end', paddingRight: 0, paddingLeft: 60 },
  visage: { width: 32, height: 32 },
  colonne: { flexShrink: 1, alignItems: 'flex-start' },
  legende: { marginBottom: 4, marginHorizontal: 4 },
  bulle: { paddingHorizontal: 15, paddingTop: 9, paddingBottom: 10, borderRadius: 20, flexDirection: 'row', alignItems: 'center', gap: 8 },
  autre: { backgroundColor: c.surface, borderBottomLeftRadius: 6 },
  mienne: { backgroundColor: c.accent, borderBottomRightRadius: 6 },
  autreSuite: { borderTopLeftRadius: 6 },
  mienneSuite: { borderTopRightRadius: 6 },
  supprime: { borderWidth: 1, borderColor: c.filet },
  photo: { width: 224, height: 224, borderRadius: RAYONS.carte, backgroundColor: c.surface },
  saisie: { flexDirection: 'row', alignItems: 'flex-end', gap: 9, paddingHorizontal: MARGE - 4, paddingTop: 10, borderTopWidth: 1, borderTopColor: c.filet, backgroundColor: c.fond },
  rond: { width: TOUCHE + 4, height: TOUCHE + 4, borderRadius: RAYONS.rond, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  envoyer: { backgroundColor: c.accent },
  champ: { flex: 1, minHeight: TOUCHE + 4, maxHeight: 130, borderRadius: 24, backgroundColor: c.surface, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 13, fontFamily: POLICES.texte, fontSize: 16, color: c.texte },
  loupe: { flex: 1, backgroundColor: MARQUE.navy, alignItems: 'center', justifyContent: 'center' },
  grande: { width: '100%', height: '88%' },
}));
