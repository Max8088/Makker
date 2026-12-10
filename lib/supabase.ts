import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';

export const SUPABASE_URL = 'https://cabsrxleafmowciqttmb.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNhYnNyeGxlYWZtb3djaXF0dG1iIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzYwMDY3NjksImV4cCI6MjA5MTU4Mjc2OX0.wcHcExXLVuwwXKEe9KBpz9VhyRqzkBdDet90DH1Gu3c';

/** Où la connexion est rangée sur le téléphone (nom par défaut de Supabase : le changer déconnecterait tout le monde). */
const CLE_SESSION = 'sb-cabsrxleafmowciqttmb-auth-token';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    storageKey: CLE_SESSION,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

/** Vrai si quelqu'un est déjà connecté sur ce téléphone. Réponse immédiate, sans réseau. */
export async function sessionEnregistree(): Promise<boolean> {
  try {
    return !!(await AsyncStorage.getItem(CLE_SESSION));
  } catch {
    return false;
  }
}
