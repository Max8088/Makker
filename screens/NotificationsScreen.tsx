import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatars';
import BarreEtat from '../components/BarreEtat';
import { useBarreMasquee } from '../components/BarreOnglets';
import SwipeBack from '../components/SwipeBack';
import BarreTitre from '../components/ui/BarreTitre';
import Bouton from '../components/ui/Bouton';
import Texte from '../components/ui/Texte';
import { quand } from '../lib/messagerie';
import { avecDelai, debutSortie, titreJour, titreSortie, type Personne, type Sortie } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, creerStyles, useCouleurs } from '../theme';
import PublicProfileScreen from './PublicProfileScreen';
import RideDetailScreen from './RideDetailScreen';

type Notif = { id: string; read: boolean; created_at: string; qui: Personne; sortie: Sortie | null };

/** Qui a rejoint mes sorties. */
export default function NotificationsScreen({ onBack }: { onBack: () => void }) {
  const c = useCouleurs();
  const styles = useStyles();
  const bas = useSafeAreaInsets().bottom;
  useBarreMasquee();
  const [notifs, setNotifs] = useState<Notif[]>([]);
  const [statut, setStatut] = useState<'chargement' | 'pret' | 'erreur'>('chargement');
  const [profil, setProfil] = useState<string | null>(null);
  const [sortie, setSortie] = useState<Sortie | null>(null);

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      if (!session) throw new Error('Connexion indisponible');
      const { data, error } = await avecDelai(Promise.resolve(supabase.from('notifications').select('*')
        .eq('user_id', session.user.id).eq('type', 'new_participant').order('created_at', { ascending: false }).limit(50)));
      if (error) throw error;
      const lignes = data ?? [];
      const ids = (cle: 'actor_id' | 'sortie_id') => [...new Set(lignes.map(n => n[cle]).filter(Boolean))];
      const [profils, sorties] = lignes.length === 0 ? [{ data: [], error: null }, { data: [], error: null }] : await avecDelai(Promise.all([
        supabase.from('profiles').select('id, prenom, avatar_url').in('id', ids('actor_id')),
        supabase.from('sorties').select('*').in('id', ids('sortie_id')),
      ]));
      if (profils.error) throw profils.error;
      if (!monte.current) return;
      setNotifs(lignes.flatMap(n => {
        const qui = (profils.data as Personne[]).find(p => p.id === n.actor_id);
        return qui ? [{ id: n.id, read: n.read, created_at: n.created_at, qui, sortie: ((sorties.data ?? []) as Sortie[]).find(s => s.id === n.sortie_id) ?? null }] : [];
      }));
      setStatut('pret');
      const nonLues = lignes.filter(n => !n.read).map(n => n.id);
      if (nonLues.length > 0) await supabase.from('notifications').update({ read: true }).in('id', nonLues);
    } catch (e) {
      console.error('Erreur chargement des notifications:', e);
      if (monte.current) setStatut(s => (s === 'pret' ? s : 'erreur'));
    }
  }, []);

  useEffect(() => { charger(); }, [charger]);

  return (
    <View style={styles.cadre}>
      {!profil && !sortie && <BarreEtat surFondClair={!c.sombre} />}
      <SwipeBack onSwipeBack={onBack}>
        <View style={styles.page}>
          <BarreTitre titre="Notifications" onRetour={onBack} />
          <ScrollView contentContainerStyle={{ paddingBottom: bas + 24 }}>
            {statut === 'erreur' && (
              <View style={styles.message}>
                <Texte variante="titre">Impossible de charger</Texte>
                <Texte couleur="texteDoux">Vérifie ta connexion, puis réessaie.</Texte>
                <Bouton titre="Réessayer" icone="arrow-clockwise" onPress={() => { setStatut('chargement'); charger(); }} />
              </View>
            )}
            {statut === 'pret' && notifs.length === 0 && (
              <View style={styles.message}>
                <Texte variante="titre">Rien de neuf</Texte>
                <Texte couleur="texteDoux">Quand quelqu’un rejoindra une de tes sorties, tu le verras ici.</Texte>
              </View>
            )}
            {notifs.map(n => (
              <Pressable
                key={n.id} style={({ pressed }) => [styles.ligne, pressed && { opacity: 0.6 }]}
                onPress={() => (n.sortie ? setSortie(n.sortie) : setProfil(n.qui.id))} accessibilityRole="button"
                accessibilityLabel={`${n.qui.prenom} a rejoint ${n.sortie ? titreSortie(n.sortie) : 'ta sortie'}${n.read ? '' : ', non lu'}`}
              >
                <Pressable onPress={() => setProfil(n.qui.id)} accessibilityRole="button" accessibilityLabel={`Voir le profil de ${n.qui.prenom}`}>
                  <Avatar personne={n.qui} taille={52} />
                </Pressable>
                <View style={styles.infos}>
                  <View style={styles.rang}>
                    <Texte variante="nom" numberOfLines={1} style={{ flexShrink: 1 }}>{n.qui.prenom} a rejoint ta sortie</Texte>
                    <Texte variante="petit" couleur="texteDoux">{quand(n.created_at)}</Texte>
                  </View>
                  <View style={styles.rang}>
                    <Texte variante="detail" couleur="texteDoux" numberOfLines={1} style={{ flexShrink: 1 }}>
                      {n.sortie ? `${titreSortie(n.sortie)}, ${titreJour(debutSortie(n.sortie)).toLowerCase()}` : 'Sortie supprimée'}
                    </Texte>
                    {!n.read && <View style={styles.point} />}
                  </View>
                </View>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </SwipeBack>
      {profil && <View style={StyleSheet.absoluteFill} accessibilityViewIsModal><PublicProfileScreen userId={profil} onBack={() => setProfil(null)} /></View>}
      {sortie && <View style={StyleSheet.absoluteFill} accessibilityViewIsModal><RideDetailScreen sortie={sortie} onBack={() => setSortie(null)} /></View>}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  // Transparent : pendant le glissement de retour, on voit la page d'en dessous.
  cadre: { flex: 1 },
  page: { flex: 1, backgroundColor: c.fond },
  message: { paddingHorizontal: MARGE, paddingTop: 40, gap: 12 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: MARGE, paddingVertical: 11 },
  infos: { flex: 1, gap: 4 },
  rang: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent, borderWidth: 1.5, borderColor: c.surAccentDoux },
}));
