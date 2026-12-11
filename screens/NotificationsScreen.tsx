import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';
import SwipeBack from '../components/SwipeBack';
import { useBarreMasquee } from '../components/BarreOnglets';
import PublicProfileScreen from './PublicProfileScreen';

const SPORT_EMOJIS: { [key: string]: string } = {
  route: '🚴', vtt: '🚵', trail: '🏔️', running: '🏃',
};

type NotifType = 'partner_request' | 'partner_accepted' | 'new_participant';

type Notification = {
  id: string;
  type: NotifType;
  actor_id: string;
  sortie_id?: string | null;
  partnership_id?: string | null;
  read: boolean;
  handled: boolean;
  created_at: string;
  // Enrichi
  actorName?: string;
  actorAvatar?: string;
  sortieTitle?: string;
};

type Props = { onBack: () => void; };

// Formatage relatif du temps ("il y a 2h", "hier"...)
const timeAgo = (dateStr: string): string => {
  const diff = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return "à l'instant";
  if (mins < 60) return `il y a ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `il y a ${hours}h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return 'hier';
  if (days < 7) return `il y a ${days} j`;
  return new Date(dateStr).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
};

export default function NotificationsScreen({ onBack }: Props) {
  const [notifs, setNotifs] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(true);
  const [showProfile, setShowProfile] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  useBarreMasquee();

  const fetchNotifs = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    const { data } = await supabase
      .from('notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(50);

    if (!data || data.length === 0) {
      setNotifs([]);
      setLoading(false);
      return;
    }

    // Enrichit avec les profils des acteurs et les titres de sorties
    const actorIds = [...new Set(data.map(n => n.actor_id).filter(Boolean))];
    const sortieIds = [...new Set(data.map(n => n.sortie_id).filter(Boolean))];

    const { data: profiles } = actorIds.length > 0
      ? await supabase.from('profiles').select('id, prenom, nom, avatar_url').in('id', actorIds)
      : { data: [] };

    const { data: sorties } = sortieIds.length > 0
      ? await supabase.from('sorties').select('id, titre, sport').in('id', sortieIds)
      : { data: [] };

    const profileMap: { [id: string]: any } = {};
    (profiles || []).forEach(p => { profileMap[p.id] = p; });
    const sortieMap: { [id: string]: any } = {};
    (sorties || []).forEach(s => { sortieMap[s.id] = s; });

    const enriched: Notification[] = data.map(n => ({
      ...n,
      actorName: profileMap[n.actor_id] ? `${profileMap[n.actor_id].prenom} ${profileMap[n.actor_id].nom}` : 'Quelqu\'un',
      actorAvatar: profileMap[n.actor_id]?.avatar_url,
      sortieTitle: n.sortie_id ? sortieMap[n.sortie_id]?.titre : undefined,
    }));

    setNotifs(enriched);
    setLoading(false);

    // Marque toutes les notifs comme lues (pour le badge)
    const unreadIds = data.filter(n => !n.read).map(n => n.id);
    if (unreadIds.length > 0) {
      await supabase.from('notifications').update({ read: true }).in('id', unreadIds);
    }
  };

  useFocusEffect(
    useCallback(() => { fetchNotifs(); }, [])
  );

  // Accepter une demande de partenariat depuis la notif
  const acceptRequest = async (notif: Notification) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setActionLoading(notif.id);

    const { error } = await supabase
      .from('partnerships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('requester_id', notif.actor_id)
      .eq('addressee_id', user.id);

    if (!error) {
      await supabase.from('notifications').update({ handled: true }).eq('id', notif.id);
      setNotifs(prev => prev.map(n => n.id === notif.id ? { ...n, handled: true } : n));
    } else {
      Alert.alert('Erreur', "Impossible d'accepter la demande.");
    }
    setActionLoading(null);
  };

  // Refuser une demande de partenariat depuis la notif
  const declineRequest = async (notif: Notification) => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setActionLoading(notif.id);

    const { error } = await supabase
      .from('partnerships')
      .delete()
      .eq('requester_id', notif.actor_id)
      .eq('addressee_id', user.id);

    if (!error) {
      await supabase.from('notifications').update({ handled: true }).eq('id', notif.id);
      setNotifs(prev => prev.map(n => n.id === notif.id ? { ...n, handled: true } : n));
    } else {
      Alert.alert('Erreur', "Impossible de refuser la demande.");
    }
    setActionLoading(null);
  };

  const renderNotif = (notif: Notification) => {
    const initiales = notif.actorName
      ? notif.actorName.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 2)
      : '?';

    // Texte selon le type
    let icon = '🔔';
    let message: React.ReactNode = null;

    if (notif.type === 'partner_request') {
      icon = '🤝';
      message = <><Text style={styles.actorName}>{notif.actorName}</Text> souhaite devenir ton partenaire</>;
    } else if (notif.type === 'partner_accepted') {
      icon = '✅';
      message = <><Text style={styles.actorName}>{notif.actorName}</Text> a accepté ta demande de partenariat</>;
    } else if (notif.type === 'new_participant') {
      icon = '🏁';
      message = <><Text style={styles.actorName}>{notif.actorName}</Text> a rejoint ta sortie {notif.sortieTitle ? <Text style={styles.actorName}>«{notif.sortieTitle}»</Text> : ''}</>;
    }

    return (
      <View key={notif.id} style={[styles.notifCard, !notif.read && styles.notifCardUnread]}>
        <TouchableOpacity
          style={styles.notifMain}
          onPress={() => setShowProfile(notif.actor_id)}
          activeOpacity={0.8}
        >
          <View style={styles.avatarWrap}>
            {notif.actorAvatar ? (
              <Image source={{ uri: notif.actorAvatar }} style={styles.avatarImg} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <Text style={styles.avatarInitials}>{initiales}</Text>
              </View>
            )}
            <View style={styles.iconBadge}>
              <Text style={styles.iconBadgeText}>{icon}</Text>
            </View>
          </View>

          <View style={styles.notifContent}>
            <Text style={styles.notifText}>{message}</Text>
            <Text style={styles.notifTime}>{timeAgo(notif.created_at)}</Text>
          </View>
        </TouchableOpacity>

        {/* Boutons Accepter/Refuser pour les demandes de partenariat non traitées */}
        {notif.type === 'partner_request' && !notif.handled && (
          <View style={styles.actionRow}>
            <TouchableOpacity
              style={[styles.acceptBtn, actionLoading === notif.id && { opacity: 0.6 }]}
              onPress={() => acceptRequest(notif)}
              disabled={actionLoading === notif.id}
              activeOpacity={0.85}
            >
              <Text style={styles.acceptText}>Accepter</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.declineBtn, actionLoading === notif.id && { opacity: 0.6 }]}
              onPress={() => declineRequest(notif)}
              disabled={actionLoading === notif.id}
              activeOpacity={0.85}
            >
              <Text style={styles.declineText}>Refuser</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Statut une fois traité */}
        {notif.type === 'partner_request' && notif.handled && (
          <View style={styles.handledRow}>
            <Text style={styles.handledText}>✓ Demande traitée</Text>
          </View>
        )}
      </View>
    );
  };

  if (showProfile) {
    return <PublicProfileScreen userId={showProfile} onBack={() => { setShowProfile(null); fetchNotifs(); }} />;
  }

  return (
    <SwipeBack onSwipeBack={onBack}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Notifications</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: 40 }}>
          {loading ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyText}>Chargement...</Text>
            </View>
          ) : notifs.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptyEmoji}>🔔</Text>
              <Text style={styles.emptyText}>Aucune notification</Text>
              <Text style={styles.emptySub}>Tu seras notifié ici des demandes de partenariat et de l'activité sur tes sorties.</Text>
            </View>
          ) : (
            notifs.map(renderNotif)
          )}
        </ScrollView>
      </View>
    </SwipeBack>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F3FF', paddingTop: 56 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 8 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EEEDFE', alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 18, color: '#5B52F0' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: '#1a1a2e' },

  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 80, gap: 8 },
  emptyEmoji: { fontSize: 44, marginBottom: 4 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#8888bb' },
  emptySub: { fontSize: 13, color: '#bbbbdd', textAlign: 'center', paddingHorizontal: 40 },

  notifCard: {
    backgroundColor: '#fff', borderRadius: 16, padding: 12,
    borderWidth: 1, borderColor: '#E8E6FF',
    shadowColor: '#5B52F0', shadowOpacity: 0.05, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6, elevation: 2,
  },
  notifCardUnread: { borderColor: '#5B52F0', borderWidth: 1.5, backgroundColor: '#FBFAFF' },
  notifMain: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  avatarWrap: { width: 48, height: 48 },
  avatarImg: { width: 48, height: 48, borderRadius: 14 },
  avatarPlaceholder: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#5B52F0', alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontSize: 16, fontWeight: '700', color: '#fff' },
  iconBadge: {
    position: 'absolute', bottom: -2, right: -2,
    width: 22, height: 22, borderRadius: 11, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#E8E6FF',
  },
  iconBadgeText: { fontSize: 11 },
  notifContent: { flex: 1, gap: 3 },
  notifText: { fontSize: 13, color: '#1a1a2e', lineHeight: 18 },
  actorName: { fontWeight: '700' },
  notifTime: { fontSize: 11, color: '#8888bb' },

  actionRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  acceptBtn: { flex: 1, backgroundColor: '#5B52F0', borderRadius: 10, paddingVertical: 9, alignItems: 'center' },
  acceptText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  declineBtn: { flex: 1, backgroundColor: '#fff', borderRadius: 10, paddingVertical: 9, alignItems: 'center', borderWidth: 1.5, borderColor: '#E8E6FF' },
  declineText: { color: '#8888bb', fontSize: 13, fontWeight: '600' },
  handledRow: { marginTop: 10, paddingTop: 10, borderTopWidth: 1, borderTopColor: '#F4F3FF' },
  handledText: { fontSize: 12, color: '#8888bb', fontWeight: '600', textAlign: 'center' },
});