import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Image, Platform, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import * as AppleAuthentication from 'expo-apple-authentication';
import { StatusBar } from 'expo-status-bar';
import * as WebBrowser from 'expo-web-browser';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import PhotoCadree, { FonduHaut } from '../components/PhotoCadree';
import Bouton from '../components/ui/Bouton';
import Champ from '../components/ui/Champ';
import FormulaireDefilant from '../components/ui/FormulaireDefilant';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import {
  MDP_MIN, avecApple, avecGoogle, changerMotDePasse, confirmerAdresse, demanderCode, messageErreur, pasConfirme,
  renvoyerConfirmation, sInscrire, seConnecter,
} from '../lib/connexion';
import { photoDeSport } from '../lib/photos';
import { MARGE, MARQUE, RAYONS, creerStyles, useCouleurs } from '../theme';

const CGU = 'https://max8088.github.io/Makker/cgu.html';
const CONFIDENTIALITE = 'https://max8088.github.io/Makker/';

/**
 * accueil : l'affiche. connexion et inscription : par e-mail. oubli : on demande un code. code : on le saisit avec un
 * nouveau mot de passe. verifier : on confirme son adresse après une inscription.
 */
type Page = 'accueil' | 'connexion' | 'inscription' | 'oubli' | 'code' | 'verifier';

const TITRES: Record<Exclude<Page, 'accueil'>, string> = {
  connexion: 'Te revoilà !', inscription: 'Bienvenue !', oubli: 'Mot de passe oublié', code: 'Nouveau mot de passe', verifier: 'Vérifie tes e-mails',
};

/** Première page de l'app. Une fois connectée, c'est App.tsx qui fait entrer la personne. */
export default function AuthScreen() {
  const c = useCouleurs();
  const styles = useStyles();
  const { width: largeur, height: hauteur } = useWindowDimensions();
  const { top: haut, bottom: bas } = useSafeAreaInsets();

  const [page, setPage] = useState<Page>('accueil');
  const [prenom, setPrenom] = useState('');
  const [email, setEmail] = useState('');
  const [mdp, setMdp] = useState('');
  const [mdpVisible, setMdpVisible] = useState(false);
  const [code, setCode] = useState('');
  const [enCours, setEnCours] = useState<'apple' | 'google' | 'email' | null>(null);
  const [apple, setApple] = useState(false);
  const [panneau, setPanneau] = useState(0);
  const [photoAffichee, setPhotoAffichee] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'ios') AppleAuthentication.isAvailableAsync().then(setApple).catch(() => {});
  }, []);

  const ouvrir = (adresse: string) => { WebBrowser.openBrowserAsync(adresse).catch(e => console.error('Erreur ouverture:', e)); };

  /** Lance une action, et montre une erreur en français si elle échoue. */
  const tenter = async (quoi: NonNullable<typeof enCours>, titre: string, action: () => Promise<unknown>) => {
    if (enCours) return;
    setEnCours(quoi);
    try {
      await action();
    } catch (e) {
      console.error(titre, e);
      Alert.alert(titre, messageErreur(e));
      if (pasConfirme(e)) setPage('verifier');
    } finally {
      setEnCours(null);
    }
  };

  const manque = (message: string) => Alert.alert('Il manque quelque chose', message);

  const valider = () => {
    if (page !== 'code' && page !== 'verifier' && !/\S+@\S+\.\S+/.test(email.trim())) return manque('Écris ton adresse e-mail.');
    if (page === 'inscription' && !prenom.trim()) return manque('Écris ton prénom : c’est le nom que les autres voient.');
    if (page === 'connexion' && !mdp) return manque('Écris ton mot de passe.');
    if ((page === 'inscription' || page === 'code') && mdp.length < MDP_MIN) return manque(`Choisis un mot de passe d’au moins ${MDP_MIN} caractères.`);
    if ((page === 'code' || page === 'verifier') && !code.trim()) return manque('Écris le code reçu par e-mail.');

    if (page === 'connexion') tenter('email', 'Connexion impossible', () => seConnecter(email, mdp));
    if (page === 'inscription') {
      tenter('email', 'Inscription impossible', async () => {
        if (await sInscrire(prenom, email, mdp)) { setCode(''); setPage('verifier'); }
      });
    }
    if (page === 'oubli') envoyerCode();
    if (page === 'code') tenter('email', 'Mot de passe non changé', () => changerMotDePasse(email, code, mdp));
    if (page === 'verifier') tenter('email', 'Adresse non confirmée', () => confirmerAdresse(email, code));
  };

  const envoyerCode = () => tenter('email', 'Code non envoyé', async () => {
    await demanderCode(email);
    setCode('');
    setMdp('');
    setPage('code');
  });

  const renvoyer = () => tenter('email', 'E-mail non envoyé', async () => {
    await renvoyerConfirmation(email);
    Alert.alert('E-mail envoyé', 'Regarde aussi dans tes courriers indésirables.');
  });

  const lien = (titre: string, action: () => void) => (
    <Pressable onPress={action} disabled={!!enCours} style={styles.lien} accessibilityRole="button">
      <Texte variante="detailFort" style={styles.souligne}>{titre}</Texte>
    </Pressable>
  );

  // Apple demande que chacun accepte ces règles avant d'entrer.
  const regles = (couleur: 'surAccentDoux' | 'texteDoux') => (
    <Texte variante="petit" couleur={couleur} style={styles.regles}>
      En continuant, tu acceptes les <Texte variante="petit" couleur={couleur} style={[styles.regles, styles.souligne]} onPress={() => ouvrir(CGU)}>conditions</Texte> et
      la <Texte variante="petit" couleur={couleur} style={[styles.regles, styles.souligne]} onPress={() => ouvrir(CONFIDENTIALITE)}>confidentialité</Texte>.
      Aucun contenu offensant ni comportement abusif n’est toléré.
    </Texte>
  );

  if (page === 'accueil') {
    return (
      <View style={styles.accueil}>
        <StatusBar style="light" />
        {panneau > 0 && <PhotoCadree photo={photoDeSport('route')} largeur={largeur} hauteur={Math.max(160, hauteur - panneau + 1)} onAffichee={setPhotoAffichee} />}
        <FonduHaut haut={haut} />
        <View style={[styles.panneau, { paddingBottom: Math.max(bas, 14) + 6 }]} onLayout={e => setPanneau(e.nativeEvent.layout.height)}>
          <Texte variante="affiche" couleur="surAccent" style={styles.devise} accessibilityRole="header">Ensemble,{'\n'}plus loin</Texte>
          <Texte variante="corps" couleur="surAccentDoux" style={styles.promesse}>Vélo, trail, running : trouve avec qui sortir, près de Lyon.</Texte>
          <View style={styles.boutons}>
            {apple && (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE}
                cornerRadius={RAYONS.bouton} style={styles.apple}
                onPress={() => { tenter('apple', 'Connexion impossible', avecApple); }}
              />
            )}
            <Pressable
              onPress={() => { tenter('google', 'Connexion impossible', avecGoogle); }} disabled={!!enCours}
              style={({ pressed }) => [styles.google, pressed && { opacity: 0.85 }]} accessibilityRole="button" accessibilityLabel="Continuer avec Google"
            >
              {enCours === 'google' ? <ActivityIndicator color={MARQUE.navy} /> : (
                <>
                  <Image source={require('../assets/google.png')} style={styles.logoGoogle} />
                  <Texte variante="bouton" style={styles.googleTexte}>Continuer avec Google</Texte>
                </>
              )}
            </Pressable>
            <Pressable
              onPress={() => setPage('connexion')} disabled={!!enCours} style={({ pressed }) => [styles.email, pressed && { opacity: 0.85 }]}
              accessibilityRole="button" accessibilityLabel="Continuer avec un e-mail"
            >
              <Icone nom="envelope-simple" taille={22} poids="gras" couleur={MARQUE.blanc} />
              <Texte variante="bouton" couleur="surAccent">Continuer avec un e-mail</Texte>
            </Pressable>
          </View>
          {regles('surAccentDoux')}
        </View>
      </View>
    );
  }

  const choix = page === 'connexion' || page === 'inscription';
  const champMdp = (nouveau: boolean) => (
    <View style={styles.bloc}>
      <Texte variante="corpsFort">{page === 'code' ? 'Nouveau mot de passe' : 'Mot de passe'}</Texte>
      <Champ
        icone="lock-simple" value={mdp} onChangeText={setMdp} secureTextEntry={!mdpVisible} autoCapitalize="none" autoCorrect={false}
        textContentType={nouveau ? 'newPassword' : 'password'} autoComplete={nouveau ? 'new-password' : 'current-password'}
        placeholder={nouveau ? `${MDP_MIN} caractères au moins` : undefined} returnKeyType="go" onSubmitEditing={valider}
        bouton={{ icone: mdpVisible ? 'eye-slash' : 'eye', libelle: mdpVisible ? 'Cacher le mot de passe' : 'Montrer le mot de passe', onPress: () => setMdpVisible(v => !v) }}
      />
    </View>
  );
  const champCode = (
    <View style={styles.bloc}>
      <Texte variante="corpsFort">Code reçu par e-mail</Texte>
      <Champ value={code} onChangeText={setCode} keyboardType="number-pad" textContentType="oneTimeCode" autoComplete="one-time-code" maxLength={10} placeholder="123456" />
    </View>
  );
  const adresse = email.trim();

  return (
    <>
      <StatusBar style={c.sombre ? 'light' : 'dark'} />
      <FormulaireDefilant
        page={page}
        entete={(
          <View style={{ paddingTop: haut + 2, paddingLeft: 8, backgroundColor: c.fond }}>
            <Pressable
              onPress={() => setPage(page === 'oubli' || page === 'code' || page === 'verifier' ? 'connexion' : 'accueil')} style={styles.retour}
              accessibilityRole="button" accessibilityLabel="Retour"
            >
              <Icone nom="arrow-left" taille={25} poids="gras" />
            </Pressable>
          </View>
        )}
        pied={(
          <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
            <Bouton
              titre={{ connexion: 'Me connecter', inscription: 'Créer mon compte', oubli: 'Recevoir un code', code: 'Enregistrer', verifier: 'Valider' }[page]}
              enCours={enCours === 'email'} onPress={valider}
            />
          </View>
        )}
      >
        <Texte variante="ecran" accessibilityRole="header">{TITRES[page]}</Texte>

        {choix && (
          <View style={styles.segments}>
            {(['connexion', 'inscription'] as const).map(p => (
              <Pressable key={p} style={[styles.segment, page === p && styles.segmentActif]} onPress={() => setPage(p)} accessibilityRole="button" accessibilityState={{ selected: page === p }}>
                <Texte variante="detailFort" style={{ fontSize: 15, color: page === p ? c.surSelection : c.texte }}>{p === 'connexion' ? 'Me connecter' : 'M’inscrire'}</Texte>
              </Pressable>
            ))}
          </View>
        )}
        {page === 'oubli' && <Texte couleur="texteDoux">Écris l’adresse de ton compte : nous t’enverrons un code.</Texte>}
        {page === 'code' && <Texte couleur="texteDoux">Nous avons envoyé un code à {adresse}. Regarde aussi dans tes courriers indésirables.</Texte>}
        {page === 'verifier' && <Texte couleur="texteDoux">Nous avons envoyé un e-mail à {adresse}. Écris ici le code qu’il contient, ou touche son lien.</Texte>}

        {page === 'inscription' && (
          <View style={styles.bloc}>
            <Texte variante="corpsFort">Prénom</Texte>
            <Champ icone="user" value={prenom} onChangeText={setPrenom} autoComplete="given-name" textContentType="givenName" maxLength={30} returnKeyType="done" />
          </View>
        )}
        {(choix || page === 'oubli') && (
          <View style={styles.bloc}>
            <Texte variante="corpsFort">E-mail</Texte>
            <Champ
              icone="envelope-simple" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoCorrect={false}
              autoComplete="email" textContentType="username" returnKeyType={page === 'oubli' ? 'go' : 'done'} onSubmitEditing={page === 'oubli' ? valider : undefined}
            />
          </View>
        )}
        {(page === 'code' || page === 'verifier') && champCode}
        {choix && champMdp(page === 'inscription')}
        {page === 'code' && champMdp(true)}

        {page === 'connexion' && lien('Mot de passe oublié ?', () => setPage('oubli'))}
        {page === 'code' && lien('Je n’ai rien reçu, renvoyer le code', envoyerCode)}
        {page === 'verifier' && (
          <View>
            {lien('J’ai touché le lien, me connecter', () => { tenter('email', 'Connexion impossible', () => seConnecter(email, mdp)); })}
            {lien('Je n’ai rien reçu, renvoyer l’e-mail', renvoyer)}
          </View>
        )}
        {page === 'inscription' && regles('texteDoux')}
      </FormulaireDefilant>
    </>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  accueil: { flex: 1, backgroundColor: MARQUE.navy },
  panneau: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.accent, paddingHorizontal: MARGE + 4, paddingTop: 24 },
  devise: { fontSize: 46, lineHeight: 45, letterSpacing: -2.2 },
  promesse: { marginTop: 12 },
  boutons: { gap: 10, marginTop: 20, marginBottom: 14 },
  apple: { height: 52, width: '100%' },
  google: { height: 52, borderRadius: RAYONS.bouton, backgroundColor: MARQUE.blanc, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  googleTexte: { color: MARQUE.navy },
  logoGoogle: { width: 20, height: 20 },
  email: { height: 52, borderRadius: RAYONS.bouton, backgroundColor: MARQUE.voileLeger, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  regles: { textAlign: 'center', fontSize: 12.5, lineHeight: 17 },
  souligne: { textDecorationLine: 'underline' },
  retour: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  bloc: { gap: 10 },
  segments: { flexDirection: 'row', height: 52, borderRadius: 26, backgroundColor: c.surface, padding: 4 },
  segment: { flex: 1, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  segmentActif: { backgroundColor: c.selection },
  lien: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  pied: { paddingHorizontal: MARGE, paddingTop: 12, backgroundColor: c.fond },
}));
