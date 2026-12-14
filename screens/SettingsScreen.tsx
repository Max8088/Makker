import React, { useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import Constants from 'expo-constants';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatars';
import BarreEtat from '../components/BarreEtat';
import { useBarreMasquee } from '../components/BarreOnglets';
import SwipeBack from '../components/SwipeBack';
import BarreTitre from '../components/ui/BarreTitre';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import { enregistrerTelephone, jamaisDemande } from '../lib/notifications';
import type { Profil } from '../lib/profils';
import { avecDelai } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, MARQUE, RAYONS, creerStyles, useCouleurs } from '../theme';
import type { NomIcone } from '../theme/icones';
import AdminScreen from './AdminScreen';
import AvisScreen from './AvisScreen';
import EditProfileScreen from './EditProfileScreen';

const PAGE_CONFIDENTIALITE = 'https://max8088.github.io/Makker/';
const PAGE_CGU = 'https://max8088.github.io/Makker/cgu.html';
/**
 * Page « Écrire un avis » de la fiche Makker. Apple demande qu'un bouton ouvre cette page : la petite fenêtre de note
 * intégrée (expo-store-review) peut ne rien afficher quand on la demande sur un toucher.
 */
const NOTER = Platform.OS === 'android'
  ? 'https://play.google.com/store/apps/details?id=com.maximegilardone.makker&showAllReviews=true'
  : 'https://apps.apple.com/app/id6795246437?action=write-review';

type Props = { profil: Profil; onBack: () => void; onModifie: () => void };

export default function SettingsScreen({ profil, onBack, onModifie }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  useBarreMasquee();
  const [page, setPage] = useState<'modifier' | 'admin' | 'avis' | null>(null);
  const [suppression, setSuppression] = useState(false);
  const [alertes, setAlertes] = useState(profil.alertes_sorties !== false);

  const changerAlertes = async (oui: boolean) => {
    setAlertes(oui);
    const { error } = await supabase.from('profiles').update({ alertes_sorties: oui }).eq('id', profil.id);
    if (error) {
      console.error('Erreur réglage des alertes:', error);
      setAlertes(!oui);
      Alert.alert('Réglage non enregistré', 'Vérifie ta connexion et réessaie.');
      return;
    }
    if (oui) enregistrerTelephone(profil.id, true);
    onModifie();
  };

  /** La première fois, l'iPhone pose la question. Ensuite, ça se passe dans ses réglages. */
  const reglerNotifications = async () => {
    if (await jamaisDemande()) await enregistrerTelephone(profil.id, true);
    else Linking.openSettings().catch(() => {});
  };

  const seDeconnecter = () => Alert.alert('Se déconnecter ?', undefined, [
    { text: 'Annuler', style: 'cancel' },
    {
      text: 'Se déconnecter', style: 'destructive', onPress: async () => {
        // Ce téléphone ne doit plus recevoir les messages de ce compte. Sans réseau, on se déconnecte quand même.
        try {
          await avecDelai(Promise.resolve(supabase.from('push_tokens').delete().eq('user_id', profil.id)), 4000);
        } catch (e) {
          console.error('Erreur retrait du jeton:', e);
        }
        const { error } = await supabase.auth.signOut();
        if (error) {
          console.error('Erreur déconnexion:', error);
          Alert.alert('Déconnexion impossible', 'Vérifie ta connexion et réessaie.');
        }
      },
    },
  ]);

  const supprimerCompte = async () => {
    setSuppression(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) throw new Error('Session introuvable');
      const { error } = await supabase.functions.invoke('delete-account', { headers: { Authorization: `Bearer ${session.access_token}` } });
      if (error) throw error;
      await supabase.auth.signOut();
      Alert.alert('Compte supprimé', 'Ton compte a bien été supprimé.');
    } catch (e) {
      console.error('Erreur suppression du compte:', e);
      setSuppression(false);
      Alert.alert('Suppression impossible', 'Vérifie ta connexion et réessaie.');
    }
  };

  const demanderSuppression = () => Alert.alert(
    'Supprimer ton compte ?', 'Ton profil, tes sorties et tes messages seront effacés. C’est définitif.', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer', style: 'destructive', onPress: () => Alert.alert('Tu es sûr ?', 'Aucun retour en arrière possible.', [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Supprimer définitivement', style: 'destructive', onPress: supprimerCompte },
        ]),
      },
    ],
  );

  // La page s'ouvre par-dessus l'app : on revient en un geste.
  const ouvrir = (adresse: string) => {
    WebBrowser.openBrowserAsync(adresse).catch(e => {
      console.error('Erreur ouverture:', e);
      Linking.openURL(adresse).catch(() => {});
    });
  };

  const ligne = (icone: NomIcone, titre: string, action: () => void, inactif?: boolean) => (
    <Pressable
      key={titre} onPress={action} disabled={inactif} accessibilityRole="button"
      style={({ pressed }) => [styles.ligne, (pressed || inactif) && { opacity: 0.6 }]}
    >
      <Icone nom={icone} taille={24} />
      <Texte variante="corps" style={{ flex: 1 }}>{titre}</Texte>
      <Icone nom="caret-right" taille={18} poids="gras" couleur={c.texteDoux} />
    </Pressable>
  );

  return (
    <View style={styles.cadre}>
      {page === null && <BarreEtat surFondClair={!c.sombre} />}
      <SwipeBack onSwipeBack={onBack}>
        <View style={styles.page}>
          <BarreTitre titre="Réglages" onRetour={onBack} />
          <ScrollView contentContainerStyle={[styles.contenu, { paddingBottom: bas + 24 }]}>
            <Pressable
              style={({ pressed }) => [styles.carte, pressed && { opacity: 0.8 }]} onPress={() => setPage('modifier')}
              accessibilityRole="button" accessibilityLabel="Modifier mon profil"
            >
              <Avatar personne={profil} taille={58} />
              <View style={{ flex: 1 }}>
                <Texte variante="sousTitre" numberOfLines={1}>{profil.prenom}</Texte>
                <Texte variante="detail" couleur="texteDoux">Modifier mon profil</Texte>
              </View>
              <Icone nom="pencil-simple" taille={23} />
            </Pressable>

            <View>
              {profil.is_admin && ligne('shield-check', 'Administration', () => setPage('admin'))}
              {ligne('bell', 'Notifications', reglerNotifications)}
              <View style={styles.ligne}>
                <Icone nom="seal-check" taille={24} />
                <View style={{ flex: 1 }}>
                  <Texte>Sorties qui me correspondent</Texte>
                  <Texte variante="petit" couleur="texteDoux">Me prévenir quand il y en a une nouvelle</Texte>
                </View>
                <Switch value={alertes} onValueChange={changerAlertes} trackColor={{ true: c.accent, false: c.filet }} thumbColor={MARQUE.blanc} ios_backgroundColor={c.filet} accessibilityLabel="Me prévenir des nouvelles sorties qui me correspondent" />
              </View>
              {ligne('lock-simple', 'Confidentialité', () => ouvrir(PAGE_CONFIDENTIALITE))}
              {ligne('file-text', 'Conditions d’utilisation', () => ouvrir(PAGE_CGU))}
            </View>

            <View>
              {ligne('star', Platform.OS === 'android' ? 'Noter Makker sur le Play Store' : 'Noter Makker sur l’App Store', () => {
                Linking.openURL(NOTER).catch(e => console.error('Erreur ouverture de la fiche:', e));
              })}
              {ligne('chat-circle-text', 'Donner mon avis', () => setPage('avis'))}
              <Texte variante="petit" couleur="texteDoux" style={styles.note}>
                Ton avis arrive directement chez nous. Ta note aide les autres sportifs à nous trouver.
              </Texte>
            </View>

            <View>
              {ligne('sign-out', 'Se déconnecter', seDeconnecter, suppression)}
              {ligne('trash', suppression ? 'Suppression en cours' : 'Supprimer mon compte', demanderSuppression, suppression)}
            </View>

            <Texte variante="petit" couleur="texteDoux">Makker {Constants.expoConfig?.version}</Texte>
          </ScrollView>
        </View>
      </SwipeBack>
      {page === 'modifier' && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <EditProfileScreen profil={profil} onBack={() => setPage(null)} onModifie={onModifie} />
        </View>
      )}
      {page === 'avis' && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <AvisScreen onBack={() => setPage(null)} />
        </View>
      )}
      {page === 'admin' && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <BarreEtat surFondClair />
          <AdminScreen onBack={() => setPage(null)} />
        </View>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  // Transparent : pendant le glissement de retour, on voit la page d'en dessous.
  cadre: { flex: 1 },
  page: { flex: 1, backgroundColor: c.fond },
  contenu: { paddingHorizontal: MARGE, paddingTop: 10, gap: 26 },
  carte: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: RAYONS.carte, backgroundColor: c.surface },
  note: { marginTop: 10 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 58, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: c.filet },
}));
