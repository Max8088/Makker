import React, { useState, useEffect, useCallback, useRef } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { AppState, Platform } from 'react-native';
import { useFonts } from 'expo-font';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk/700Bold';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import * as Notifications from 'expo-notifications';
import * as Device from 'expo-device';
import * as SplashScreen from 'expo-splash-screen';
import FeedScreen from './screens/FeedScreen';
import MapScreen from './screens/MapScreen';
import CreateScreen from './screens/CreateScreen';
import MessagesScreen from './screens/MessagesScreen';
import ProfileScreen from './screens/ProfileScreen';
import AuthScreen from './screens/AuthScreen';
import OnboardingScreen from './screens/OnboardingScreen';
import BarreOnglets from './components/BarreOnglets';
import { FournisseurTheme, MARQUE } from './theme';
import { estOuverte } from './lib/conversationOuverte';
import { compterNonLus } from './lib/messagerie';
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

// ─── Enregistre le token push et le sauvegarde en base ───────────────────────
async function registerPushToken(userId: string) {
  // Les notifications push ne fonctionnent pas sur simulateur
  if (!Device.isDevice) return;

  const { status: existingStatus } = await Notifications.getPermissionsAsync();
  let finalStatus = existingStatus;

  if (existingStatus !== 'granted') {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  if (finalStatus !== 'granted') {
    console.log('Permission notifications refusée');
    return;
  }

  // Sur Android, il faut configurer un canal de notification
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Makker',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      lightColor: MARQUE.violet,
    });
  }

  try {
    const tokenData = await Notifications.getExpoPushTokenAsync({
      projectId: 'abf373d8-d38f-4209-bc76-619462422315',
    });

    const token = tokenData.data;

    await supabase
      .from('push_tokens')
      .upsert(
        { user_id: userId, token, updated_at: new Date().toISOString() },
        { onConflict: 'user_id' }
      );

    console.log('Push token enregistré:', token);
  } catch (e) {
    console.error('Erreur enregistrement push token:', e);
  }
}

export default function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [loading, setLoading] = useState(true);
  const [needsOnboarding, setNeedsOnboarding] = useState(false);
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
    for (const tache of [() => checkOnboarding(userId), checkUnreadConversations, () => registerPushToken(userId)]) {
      try {
        await tache();
      } catch (e) {
        console.error('Erreur au démarrage:', e);
      }
    }
  }, [checkUnreadConversations]);

  useEffect(() => {
    let isMounted = true;

    // Quelqu'un s'est déjà connecté sur ce téléphone ? On ouvre l'app tout de suite, sans attendre le réseau :
    // la connexion se renouvelle pendant que l'écran s'affiche.
    sessionEnregistree().then(dejaConnecte => {
      if (!isMounted) return;
      if (dejaConnecte) setIsLoggedIn(true);
      setLoading(false);
    });

    // ATTENTION : cette fonction ne doit jamais attendre (await) un appel à Supabase. Supabase attend qu'elle se
    // termine avant de répondre, et l'app se bloquerait à chaque renouvellement de la connexion (toutes les heures).
    const { data: { subscription } } = supabase.auth.onAuthStateChange((evenement, session) => {
      if (!isMounted) return;
      if (session) {
        setIsLoggedIn(true);
        setTimeout(() => preparer(session.user.id), 0);
      } else if (evenement === 'SIGNED_OUT') {
        prepare.current = null;
        setIsLoggedIn(false);
        setNeedsOnboarding(false);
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

  // Toucher la notification d'un message ouvre la conversation.
  useEffect(() => {
    if (!notificationTouchee || !isLoggedIn || needsOnboarding || !navigationPrete || !navigation.isReady()) return;
    const { type, sortie_id, user_id } = notificationTouchee.notification.request.content.data ?? {};
    if (type === 'message' && sortie_id) navigation.navigate('Messages', { groupe: sortie_id });
    if (type === 'prive' && user_id) navigation.navigate('Messages', { prive: user_id });
    Notifications.clearLastNotificationResponse();
  }, [notificationTouchee, isLoggedIn, needsOnboarding, navigationPrete]);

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

  if (!isLoggedIn) return <AuthScreen onLogin={() => setIsLoggedIn(true)} />;

  if (needsOnboarding) {
    return <OnboardingScreen onFinish={() => setNeedsOnboarding(false)} />;
  }

  return (
    <FournisseurTheme>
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
    </FournisseurTheme>
  );
}
