import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { MARQUE } from '../theme';
import { supabase } from './supabase';

/**
 * Prépare ce téléphone à recevoir les notifications. Rend vrai si c'est fait.
 * L'iPhone ne pose la question qu'une seule fois : `demander` n'est vrai que là où on vient d'expliquer à quoi elles servent.
 */
export async function enregistrerTelephone(userId: string, demander = false): Promise<boolean> {
  try {
    // Les notifications n'existent pas sur un simulateur.
    if (!Device.isDevice) return false;
    let { status } = await Notifications.getPermissionsAsync();
    if (status !== 'granted' && demander) ({ status } = await Notifications.requestPermissionsAsync());
    if (status !== 'granted') return false;

    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync('default', {
        name: 'Makker', importance: Notifications.AndroidImportance.MAX, vibrationPattern: [0, 250, 250, 250], lightColor: MARQUE.violet,
      });
    }
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId: 'abf373d8-d38f-4209-bc76-619462422315' });
    const { error } = await supabase.from('push_tokens').upsert({ user_id: userId, token, updated_at: new Date().toISOString() }, { onConflict: 'user_id' });
    if (error) throw error;
    return true;
  } catch (e) {
    console.error('Erreur enregistrement des notifications:', e);
    return false;
  }
}

const CLE_PROPOSE = 'notifications-proposees';

/** À noter dès qu'on a proposé les notifications : on ne le fait qu'une fois. */
export const noterProposition = () => AsyncStorage.setItem(CLE_PROPOSE, 'oui').catch(() => {});

/** Vrai pour quelqu'un de déjà inscrit qui vient d'installer l'app (nouveau téléphone, réinstallation). */
export async function doitProposer(): Promise<boolean> {
  try {
    return Device.isDevice && (await jamaisDemande()) && !(await AsyncStorage.getItem(CLE_PROPOSE));
  } catch {
    return false;
  }
}

/** Vrai si l'iPhone n'a pas encore posé la question. */
export const jamaisDemande = async () => (await Notifications.getPermissionsAsync()).status === 'undetermined';
