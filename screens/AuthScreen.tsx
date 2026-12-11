import React, { useState, useEffect } from 'react';
import {
  View, Text, TextInput, TouchableOpacity,
  StyleSheet, KeyboardAvoidingView, Platform, ScrollView, Image, Alert, Dimensions
} from 'react-native';
import * as WebBrowser from 'expo-web-browser';
import * as Linking from 'expo-linking';
import * as AppleAuthentication from 'expo-apple-authentication';
import { MDP_MIN, changerMotDePasse, compteExistant, demanderCode, messageErreur, pasConfirme, renvoyerConfirmation } from '../lib/connexion';
import { supabase } from '../lib/supabase';

WebBrowser.maybeCompleteAuthSession();

/** oubli : on demande un code par e-mail. code : on le saisit avec un nouveau mot de passe. verifier : inscription à confirmer. */
type Mode = 'login' | 'register' | 'oubli' | 'code' | 'verifier';

const CGU_URL = 'https://max8088.github.io/Makker/cgu.html';
const PRIVACY_URL = 'https://max8088.github.io/Makker/';
const SCREEN_HEIGHT = Dimensions.get('window').height;

export default function AuthScreen({ onLogin }: { onLogin: () => void }) {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [nom, setNom] = useState('');
  const [prenom, setPrenom] = useState('');
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [appleAvailable, setAppleAvailable] = useState(false);

  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync().then(setAppleAvailable);
  }, []);

  const handleLogin = async () => {
    if (!email || !password) {
      Alert.alert('Il manque quelque chose', 'Écris ton e-mail et ton mot de passe.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (!error) {
      onLogin();
    } else if (pasConfirme(error)) {
      setMode('verifier');
      Alert.alert('Adresse à confirmer', messageErreur(error));
    } else {
      console.error('Erreur de connexion:', error);
      Alert.alert('Connexion impossible', messageErreur(error));
    }
  };

  /** Lance une action, et montre une erreur en français si elle échoue. */
  const tenter = async (titre: string, action: () => Promise<void>) => {
    setLoading(true);
    try {
      await action();
    } catch (e) {
      console.error(titre, e);
      Alert.alert(titre, messageErreur(e));
    } finally {
      setLoading(false);
    }
  };

  const handleForgot = () => {
    if (!email.trim()) {
      Alert.alert('Ton adresse e-mail', 'Écris l’adresse de ton compte, puis réessaie.');
      return;
    }
    tenter('Code non envoyé', async () => {
      await demanderCode(email);
      setCode('');
      setPassword('');
      setMode('code');
    });
  };

  const handleNewPassword = () => {
    if (!code.trim() || password.length < MDP_MIN) {
      Alert.alert('Il manque quelque chose', `Écris le code reçu par e-mail et un mot de passe d’au moins ${MDP_MIN} caractères.`);
      return;
    }
    tenter('Mot de passe non changé', async () => {
      await changerMotDePasse(email, code, password);
      onLogin();
    });
  };

  const handleResend = () => tenter('E-mail non envoyé', async () => {
    await renvoyerConfirmation(email);
    Alert.alert('E-mail envoyé', 'Regarde aussi dans tes courriers indésirables.');
  });

  const handleRegister = async () => {
    if (!email || !password || !prenom || !nom) {
      Alert.alert('Il manque quelque chose', 'Remplis tous les champs.');
      return;
    }
    if (password.length < MDP_MIN) {
      Alert.alert('Mot de passe trop court', `Choisis-en un d’au moins ${MDP_MIN} caractères.`);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase.auth.signUp({ email: email.trim(), password });
    if (error || compteExistant(data.user)) {
      setLoading(false);
      if (error) console.error('Erreur d’inscription:', error);
      Alert.alert('Inscription impossible', messageErreur(error ?? { code: 'user_already_exists' }));
      return;
    }
    if (data.user) {
      const { error: profileError } = await supabase.from('profiles').insert({
        id: data.user.id,
        prenom,
        nom,
        ville: '',
        sport_principal: 'route',
        niveau: 'intermediaire',
        onboarding_completed: false,
      });

      if (profileError) {
        console.error('Profile creation error:', profileError);
        setLoading(false);
        Alert.alert(
          'Erreur',
          "Le compte a été créé mais le profil n'a pas pu être initialisé. Contacte le support."
        );
        return;
      }
    }
    setLoading(false);
    // Sans session, Supabase attend que la personne confirme son adresse.
    if (data.session) onLogin();
    else setMode('verifier');
  };

  const handleAppleLogin = async () => {
    try {
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
      });

      if (!credential.identityToken) throw new Error('Aucun token renvoyé par Apple');

      const { data, error } = await supabase.auth.signInWithIdToken({
        provider: 'apple',
        token: credential.identityToken,
      });

      if (error) throw error;

      if (data.user) {
        const { data: existingProfile } = await supabase
          .from('profiles')
          .select('id')
          .eq('id', data.user.id)
          .single();

        if (!existingProfile) {
          // Apple ne transmet le nom qu'à la toute première connexion
          await supabase.from('profiles').insert({
            id: data.user.id,
            prenom: credential.fullName?.givenName || '',
            nom: credential.fullName?.familyName || '',
            ville: '',
            sport_principal: 'route',
            niveau: 'intermediaire',
            onboarding_completed: false,
          });
        }

        onLogin();
      }
    } catch (e: any) {
      if (e.code === 'ERR_REQUEST_CANCELED') return;
      console.error('Apple login error:', e);
      Alert.alert('Erreur', 'Impossible de se connecter avec Apple.');
    }
  };

  const handleGoogleLogin = async () => {
    setGoogleLoading(true);
    try {
      const redirectUrl = 'makker://';

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: redirectUrl,
          skipBrowserRedirect: true,
        },
      });

      if (error) throw error;
      if (!data?.url) throw new Error('No URL returned');

      const result = await WebBrowser.openAuthSessionAsync(data.url, redirectUrl);

      if (result.type === 'success' && result.url) {
        const url = result.url;
        const params = new URLSearchParams(url.split('#')[1] || url.split('?')[1] || '');

        const accessToken = params.get('access_token');
        const refreshToken = params.get('refresh_token');

        if (accessToken && refreshToken) {
          const { data: sessionData, error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });

          if (sessionError) throw sessionError;

          // Créer le profil si c'est un nouvel utilisateur Google
          if (sessionData.user) {
            const { data: existingProfile } = await supabase
              .from('profiles')
              .select('id')
              .eq('id', sessionData.user.id)
              .single();

            if (!existingProfile) {
              const fullName = sessionData.user.user_metadata?.full_name || '';
              const nameParts = fullName.split(' ');
              const prenom = nameParts[0] || '';
              const nom = nameParts.slice(1).join(' ') || '';

              await supabase.from('profiles').insert({
                id: sessionData.user.id,
                prenom,
                nom,
                ville: '',
                sport_principal: 'route',
                niveau: 'intermediaire',
                avatar_url: sessionData.user.user_metadata?.avatar_url || null,
                onboarding_completed: false,
              });
            }

            onLogin();
          }
        }
      }
    } catch (e: any) {
      console.error('Google login error:', e);
      Alert.alert('Erreur', 'Impossible de se connecter avec Google.');
    } finally {
      setGoogleLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
    >
      <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">

        {/* ─── Bloc principal : occupe tout l'écran à l'ouverture ─────────── */}
        <View style={styles.mainBlock}>

          <View style={styles.logoWrap}>
            <Image
              source={require('../assets/logo_makker.png')}
              style={styles.logoImage}
              resizeMode="contain"
            />
            <Text style={styles.logoText}>MAKKER</Text>
            <Text style={styles.logoSub}>ENSEMBLE, PLUS LOIN</Text>
          </View>

          {mode !== 'login' && mode !== 'register' ? (
            <View style={styles.aide}>
              <Text style={styles.aideTitre}>{mode === 'oubli' ? 'Mot de passe oublié' : mode === 'code' ? 'Nouveau mot de passe' : 'Vérifie tes e-mails'}</Text>
              <Text style={styles.aideTexte}>
                {mode === 'oubli' ? 'Écris l’adresse de ton compte : nous t’enverrons un code.'
                  : mode === 'code' ? `Nous avons envoyé un code à ${email.trim()}. Regarde aussi dans tes courriers indésirables.`
                    : `Nous avons envoyé un e-mail à ${email.trim()}. Ouvre-le et touche le lien pour confirmer ton adresse, puis reviens ici.`}
              </Text>
            </View>
          ) : <View style={styles.toggle}>
            <TouchableOpacity
              style={[styles.toggleBtn, mode === 'login' && styles.toggleBtnActive]}
              onPress={() => setMode('login')}
            >
              <Text style={[styles.toggleText, mode === 'login' && styles.toggleTextActive]}>Connexion</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.toggleBtn, mode === 'register' && styles.toggleBtnActive]}
              onPress={() => setMode('register')}
            >
              <Text style={[styles.toggleText, mode === 'register' && styles.toggleTextActive]}>Inscription</Text>
            </TouchableOpacity>
          </View>}

          <View style={styles.form}>

            {mode === 'register' && (
              <>
                <View style={styles.row}>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Prénom</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="ex: Maxime"
                      placeholderTextColor="#bbbbdd"
                      value={prenom}
                      onChangeText={setPrenom}
                      autoCapitalize="words"
                    />
                  </View>
                  <View style={[styles.fieldGroup, { flex: 1 }]}>
                    <Text style={styles.label}>Nom</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="ex: Dupont"
                      placeholderTextColor="#bbbbdd"
                      value={nom}
                      onChangeText={setNom}
                      autoCapitalize="words"
                    />
                  </View>
                </View>
              </>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'oubli') && <View style={styles.fieldGroup}>
              <Text style={styles.label}>Email</Text>
              <TextInput
                style={styles.input}
                placeholder="ton@email.com"
                placeholderTextColor="#bbbbdd"
                value={email}
                onChangeText={setEmail}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
              />
            </View>}

            {mode === 'code' && (
              <View style={styles.fieldGroup}>
                <Text style={styles.label}>Code reçu par e-mail</Text>
                <TextInput
                  style={styles.input}
                  placeholder="123456"
                  placeholderTextColor="#bbbbdd"
                  value={code}
                  onChangeText={setCode}
                  keyboardType="number-pad"
                  textContentType="oneTimeCode"
                  maxLength={10}
                />
              </View>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'code') && <View style={styles.fieldGroup}>
              <Text style={styles.label}>{mode === 'code' ? `Nouveau mot de passe (${MDP_MIN} caractères au moins)` : 'Mot de passe'}</Text>
              <TextInput
                style={styles.input}
                placeholder="••••••••"
                placeholderTextColor="#bbbbdd"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
              />
            </View>}

            {mode === 'login' && (
              <TouchableOpacity style={styles.forgotBtn} onPress={() => setMode('oubli')}>
                <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              style={[styles.submitBtn, loading && { opacity: 0.7 }]}
              onPress={{ login: handleLogin, register: handleRegister, oubli: handleForgot, code: handleNewPassword, verifier: handleLogin }[mode]}
              disabled={loading}
            >
              <Text style={styles.submitText}>
                {loading ? 'Chargement...' : { login: 'Se connecter', register: 'Créer mon compte', oubli: 'Recevoir un code', code: 'Enregistrer', verifier: 'C’est confirmé, me connecter' }[mode]}
              </Text>
            </TouchableOpacity>

            {mode !== 'login' && mode !== 'register' ? (
              <>
                {mode !== 'oubli' && (
                  <TouchableOpacity style={styles.lien} onPress={mode === 'code' ? handleForgot : handleResend} disabled={loading}>
                    <Text style={styles.footerLink}>Je n’ai rien reçu, renvoyer l’e-mail</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity style={styles.lien} onPress={() => setMode('login')}>
                  <Text style={styles.footerLink}>Retour à la connexion</Text>
                </TouchableOpacity>
              </>
            ) : <>
            <View style={styles.divider}>
              <View style={styles.dividerLine} />
              <Text style={styles.dividerText}>ou</Text>
              <View style={styles.dividerLine} />
            </View>

            {appleAvailable && (
              <AppleAuthentication.AppleAuthenticationButton
                buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
                buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
                cornerRadius={12}
                style={styles.appleBtn}
                onPress={handleAppleLogin}
              />
            )}

            <TouchableOpacity
              style={[styles.googleBtn, googleLoading && { opacity: 0.7 }]}
              onPress={handleGoogleLogin}
              disabled={googleLoading}
              activeOpacity={0.85}
            >
              {googleLoading ? (
                <Text style={styles.googleText}>Connexion en cours...</Text>
              ) : (
                <>
                  <Image
                    source={{ uri: 'https://www.google.com/favicon.ico' }}
                    style={styles.googleIcon}
                  />
                  <Text style={styles.googleText}>Continuer avec Google</Text>
                </>
              )}
            </TouchableOpacity>
            </>}

          </View>

        </View>
        {/* ─── Fin du bloc principal ──────────────────────────────────────── */}

        {/* ─── Zone visible en faisant défiler ────────────────────────────── */}
        {(mode === 'login' || mode === 'register') && <Text style={styles.footer}>
          {mode === 'login' ? 'Pas encore de compte ? ' : 'Déjà un compte ? '}
          <Text style={styles.footerLink} onPress={() => setMode(mode === 'login' ? 'register' : 'login')}>
            {mode === 'login' ? "S'inscrire" : 'Se connecter'}
          </Text>
        </Text>}

        <Text style={styles.legalText}>
          En continuant, tu acceptes les{' '}
          <Text style={styles.legalLink} onPress={() => Linking.openURL(CGU_URL)}>
            Conditions d'utilisation
          </Text>
          {' '}et la{' '}
          <Text style={styles.legalLink} onPress={() => Linking.openURL(PRIVACY_URL)}>
            Politique de confidentialité
          </Text>
          .{'\n'}Makker applique une tolérance zéro envers les contenus offensants et les comportements abusifs.
        </Text>

      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F3FF' },
  scroll: { paddingHorizontal: 24, paddingBottom: 32 },
  mainBlock: { minHeight: SCREEN_HEIGHT, justifyContent: 'center' },
  logoWrap: { alignItems: 'center', marginBottom: 32 },
  logoImage: { width: 90, height: 90, borderRadius: 22, marginBottom: 16 },
  logoText: { fontSize: 32, fontWeight: '800', color: '#1a1a2e', letterSpacing: 2 },
  logoSub: { fontSize: 11, color: '#7B7BAA', marginTop: 6, letterSpacing: 2 },
  toggle: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderRadius: 12,
    borderWidth: 1, borderColor: '#DDD8FF',
    padding: 4,
    marginBottom: 20,
  },
  toggleBtn: { flex: 1, paddingVertical: 10, borderRadius: 9, alignItems: 'center' },
  toggleBtnActive: { backgroundColor: '#5B52F0' },
  toggleText: { fontSize: 14, fontWeight: '500', color: '#999' },
  toggleTextActive: { color: '#fff' },
  aide: { gap: 8, marginBottom: 20 },
  aideTitre: { fontSize: 20, fontWeight: '700', color: '#1a1a2e', textAlign: 'center' },
  aideTexte: { fontSize: 14, lineHeight: 20, color: '#55557a', textAlign: 'center' },
  lien: { alignItems: 'center', paddingVertical: 8 },
  form: { gap: 14 },
  row: { flexDirection: 'row', gap: 10 },
  fieldGroup: { gap: 6 },
  label: { fontSize: 12, fontWeight: '600', color: '#7B7BAA' },
  input: {
    backgroundColor: '#fff', borderRadius: 10,
    borderWidth: 1.5, borderColor: '#DDD8FF',
    padding: 12, fontSize: 14, color: '#1a1a2e',
  },
  forgotBtn: { alignSelf: 'flex-end' },
  forgotText: { fontSize: 12, color: '#7B7BAA', fontWeight: '500' },
  submitBtn: { backgroundColor: '#5B52F0', borderRadius: 12, padding: 15, alignItems: 'center' },
  submitText: { color: '#fff', fontSize: 15, fontWeight: '600', letterSpacing: 0.5 },
  divider: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dividerLine: { flex: 1, height: 1, backgroundColor: '#e0dcff' },
  dividerText: { fontSize: 12, color: '#aaa' },
  appleBtn: { width: '100%', height: 48 },
  googleBtn: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    gap: 10, backgroundColor: '#fff', borderRadius: 12,
    borderWidth: 1.5, borderColor: '#DDD8FF', padding: 13,
  },
  googleIcon: { width: 20, height: 20 },
  googleText: { fontSize: 14, fontWeight: '500', color: '#1a1a2e' },
  footer: { textAlign: 'center', marginTop: 24, fontSize: 13, color: '#aaa' },
  footerLink: { color: '#7B7BAA', fontWeight: '600' },
  legalText: { fontSize: 11, color: '#8888bb', textAlign: 'center', lineHeight: 16, paddingHorizontal: 4, marginTop: 20 },
  legalLink: { color: '#5B52F0', fontWeight: '600', textDecorationLine: 'underline' },
});