import React, { useState, useEffect, useCallback, useRef } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Alert, AppState, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import * as Notifications from 'expo-notifications';
import * as SplashScreen from 'expo-splash-screen';
import FeedScreen from './screens/FeedScreen';
import MapScreen from './screens/MapScreen';
import CreateScreen from './screens/CreateScreen';
import MessagesScreen from './screens/MessagesScreen';
import ProfileScreen from './screens/ProfileScreen';
import AuthScreen from './screens/AuthScreen';
import OnboardingScreen, { type Arrivee } from './screens/OnboardingScreen';
import BarreOnglets from './components/BarreOnglets';
import { FournisseurTheme, MARQUE } from './theme';
import { estOuverte } from './lib/conversationOuverte';
import { compterNonLus } from './lib/messagerie';
import { doitProposer, enregistrerTelephone, noterProposition } from './lib/notifications';
import { sessionEnregistree, supabase } from './lib/supabase';

// Le logo reste affiché jusqu'à ce que l'app soit prête, sans passer par une deuxième page de chargement.
SplashScreen.preventAutoHideAsync().catch(() => {});

const Tab = createBottomTabNavigator();
const navigation = createNavigationContainerRef<any>();

const POLICES_APP = {
  SpaceGrotesk_700Bold,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  MakkerIcones: require('./assets/fonts/MakkerIcones.ttf'),
  MakkerIconesGras: require('./assets/fonts/MakkerIconesGras.ttf'),
  MakkerIconesPlein: require('./assets/fonts/MakkerIconesPlein.ttf'),
};

// ─── Config globale des notifications (affichage quand app au premier plan) ───
Notifications.setNotificationHandler({
  handleNotification: async ({ request }) => {
    const { type, sortie_id, user_id } = request.content.data ?? {};
    // La conversation est déjà à l'écran : le message s'y affiche, inutile de le signaler en plus.
    const dejaVu = estOuverte(type === 'message' ? sortie_id : type === 'prive' ? user_id : null);
    return { shouldShowBanner: !dejaVu, shouldShowList: !dejaVu, shouldPlaySound: !dejaVu, shouldSetBadge: true };
  },
});

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
  /** Vrai juste après une connexion, le temps de savoir si la personne doit encore s'inscrire. */
  const [aVerifier, setAVerifier] = useState(false);
  const [arrivee, setArrivee] = useState<Arrivee | null>(null);
  const connecte = useRef(false);
  const [unreadConversations, setUnreadConversations] = useState(0);
  const [policesPretes, erreurPolices] = useFonts(POLICES_APP);
  const [attenteTropLongue, setAttenteTropLongue] = useState(false);
  const [navigationPrete, setNavigationPrete] = useState(false);
  const notificationTouchee = Notifications.useLastNotificationResponse();

  const checkOnboarding = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .select('onboarding_completed')
      .eq('id', userId)
      .single();

    // PGRST116 : pas encore de profil. Toute autre erreur (réseau…) ne doit pas renvoyer vers l'inscription.
    if (error && error.code !== 'PGRST116') throw error;
    setNeedsOnboarding(data?.onboarding_completed !== true);
  };

  // ─── Conversations avec au moins un message non lu, de groupe ou privées ───
  const checkUnreadConversations = useCallback(async () => {
    try {
      const { data: { session } } = await supabase.auth.getSession();
      setUnreadConversations(session ? await compterNonLus(session.user.id) : 0);
    } catch (e) {
      console.error('Erreur checkUnreadConversations:', e);
    }
  }, []);

  // Ce qu'on prépare une fois la personne connectée. Rien ici ne retarde l'affichage.
  const prepare = useRef<string | null>(null);
  const preparer = useCallback(async (userId: string) => {
    if (prepare.current === userId) return;
    prepare.current = userId;
    // Pas de question sur les notifications ici : elle est posée à l'inscription, après avoir expliqué à quoi elles servent.
    for (const tache of [() => checkOnboarding(userId), checkUnreadConversations, () => enregistrerTelephone(userId)]) {
      try {
        await tache();
      } catch (e) {
        console.error('Erreur au démarrage:', e);
      }
      setAVerifier(false);
    }
  }, [checkUnreadConversations]);

  useEffect(() => {
    let isMounted = true;

    // Quelqu'un s'est déjà connecté sur ce téléphone ? On ouvre l'app tout de suite, sans attendre le réseau :
    // la connexion se renouvelle pendant que l'écran s'affiche.
    sessionEnregistree().then(dejaConnecte => {
      if (!isMounted) return;
      if (dejaConnecte) {
        connecte.current = true;
        setIsLoggedIn(true);
      }
      setLoading(false);
    });

    // ATTENTION : cette fonction ne doit jamais attendre (await) un appel à Supabase. Supabase attend qu'elle se
    // termine avant de répondre, et l'app se bloquerait à chaque renouvellement de la connexion (toutes les heures).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evenement, session) => {
      if (!isMounted) return;
      if (session) {
        if (!connecte.current) {
          connecte.current = true;
          setAVerifier(true);
          setTimeout(() => setAVerifier(false), 6000);
        }
        setIsLoggedIn(true);
        setTimeout(() => preparer(session.user.id), 0);
      } else if (evenement === 'SIGNED_OUT') {
        prepare.current = null;
        connecte.current = false;
        setIsLoggedIn(false);
        setNeedsOnboarding(false);
        setAVerifier(false);
      }
    });

    // La connexion ne se renouvelle que quand l'app est à l'écran.
    const retourSub = AppState.addEventListener('change', etat => {
      if (etat === 'active') {
        supabase.auth.startAutoRefresh();
        checkUnreadConversations();
      } else {
        supabase.auth.stopAutoRefresh();
      }
    });

    // Listener : notification reçue quand l'app est au premier plan
    const foregroundSub = Notifications.addNotificationReceivedListener(() => {
      checkUnreadConversations();
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
      retourSub.remove();
      foregroundSub.remove();
    };
  }, [preparer, checkUnreadConversations]);

  // Rafraîchit le badge périodiquement (toutes les 15s) tant que connecté
  useEffect(() => {
    if (!isLoggedIn || needsOnboarding) return;
    const interval = setInterval(checkUnreadConversations, 15000);
    return () => clearInterval(interval);
  }, [isLoggedIn, needsOnboarding, checkUnreadConversations]);

  // Toucher une notification ouvre la conversation ou la sortie dont elle parle.
  useEffect(() => {
    if (!notificationTouchee || !isLoggedIn || needsOnboarding || !navigationPrete || !navigation.isReady()) return;
    const { type, sortie_id, user_id } = notificationTouchee.notification.request.content.data ?? {};
    if (type === 'message' && sortie_id) navigation.navigate('Messages', { groupe: sortie_id });
    if (type === 'prive' && user_id) navigation.navigate('Messages', { prive: user_id });
    if ((type === 'sortie' || type === 'participant') && sortie_id) {
      supabase.from('sorties').select('*').eq('id', sortie_id).maybeSingle().then(({ data }) => { if (data) navigation.navigate('Feed', { ouvrir: data }); });
    }
    Notifications.clearLastNotificationResponse();
  }, [notificationTouchee, isLoggedIn, needsOnboarding, navigationPrete]);

  // Déjà inscrit, mais l'app vient d'être installée sur ce téléphone : on propose les notifications, une seule fois.
  useEffect(() => {
    if (!isLoggedIn || aVerifier || needsOnboarding || !navigationPrete) return;
    const minuterie = setTimeout(async () => {
      const userId = prepare.current;
      if (!userId || !(await doitProposer())) return;
      noterProposition();
      Alert.alert('On te prévient ?', 'Quand quelqu’un rejoint ta sortie, t’écrit, ou crée une sortie qui te correspond.', [
        { text: 'Plus tard', style: 'cancel' },
        { text: 'Oui', onPress: () => { enregistrerTelephone(userId, true); } },
      ]);
    }, 2500);
    return () => clearTimeout(minuterie);
  }, [isLoggedIn, aVerifier, needsOnboarding, navigationPrete]);

  // Fin de l'inscription : on ouvre la sortie touchée, ou la page « Créer ».
  useEffect(() => {
    if (!arrivee || needsOnboarding || !navigationPrete || !navigation.isReady()) return;
    if (arrivee.creer) navigation.navigate('Create');
    else if (arrivee.ouvrir) navigation.navigate('Feed', { ouvrir: arrivee.ouvrir });
    setArrivee(null);
  }, [arrivee, needsOnboarding, navigationPrete]);

  // Si les polices échouent, l'app s'ouvre quand même, avec celles de l'iPhone.
  const prete = !loading && (policesPretes || !!erreurPolices || attenteTropLongue);
  useEffect(() => {
    if (prete) SplashScreen.hideAsync().catch(() => {});
  }, [prete]);
  useEffect(() => {
    const minuterie = setTimeout(() => setAttenteTropLongue(true), 4000);
    return () => clearTimeout(minuterie);
  }, []);
  if (!prete) return null;

  return (
    <SafeAreaProvider>
      <FournisseurTheme>
        {!isLoggedIn ? <AuthScreen />
          : aVerifier ? <View style={{ flex: 1, backgroundColor: MARQUE.navy }} />
            : needsOnboarding ? <OnboardingScreen onFinish={a => { setArrivee(a ?? null); setNeedsOnboarding(false); }} />
              : (
                <NavigationContainer ref={navigation} onReady={() => setNavigationPrete(true)}>
                  <Tab.Navigator backBehavior="history" tabBar={props => <BarreOnglets {...props} />} screenOptions={{ headerShown: false }}>
                    <Tab.Screen name="Feed" component={FeedScreen} options={{ tabBarLabel: 'Sorties' }} />
                    <Tab.Screen name="Map" component={MapScreen} options={{ tabBarLabel: 'Carte' }} />
                    <Tab.Screen name="Create" component={CreateScreen} options={{ tabBarLabel: 'Créer une sortie', tabBarStyle: { display: 'none' } }} />
                    <Tab.Screen
                      name="Messages"
                      options={{ tabBarLabel: 'Messages', tabBarBadge: unreadConversations > 0 ? unreadConversations : undefined }}
                    >
                      {() => <MessagesScreen onConversationsUpdated={checkUnreadConversations} />}
                    </Tab.Screen>
                    <Tab.Screen name="Profile" component={ProfileScreen} options={{ tabBarLabel: 'Profil' }} />
                  </Tab.Navigator>
                </NavigationContainer>
              )}
      </FournisseurTheme>
    </SafeAreaProvider>
  );
}
