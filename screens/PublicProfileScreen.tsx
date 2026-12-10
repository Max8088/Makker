import React, { useState, useEffect } from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet, Image, Alert } from 'react-native';
import { supabase } from '../lib/supabase';
import SwipeBack from '../components/SwipeBack';
import DirectChatScreen from './DirectChatScreen';

const SPORT_COLORS: { [key: string]: string } = {
  route: '#4F46E5', vtt: '#F59F00', trail: '#2D6A4F', running: '#610230',
};
const SPORT_BG: { [key: string]: string } = {
  route: '#EEF2FF', vtt: '#FFFBEB', trail: '#F0FDF4', running: '#F9F0F4',
};
const SPORT_EMOJIS: { [key: string]: string } = {
  route: '🚴', vtt: '🚵', trail: '🏔️', running: '🏃',
};
const SPORT_LABELS: { [key: string]: string } = {
  route: 'Cyclisme Route', vtt: 'VTT', trail: 'Trail', running: 'Running',
};
const NIVEAU_CONFIG: { [key: string]: { color: string; bg: string } } = {
  facile:        { color: '#2D6A4F', bg: '#F0FDF4' },
  intermediaire: { color: '#D97706', bg: '#FFFBEB' },
  difficile:     { color: '#610230', bg: '#F9F0F4' },
};

const capitalize = (str: string) =>
  str ? str.charAt(0).toUpperCase() + str.slice(1) : str;

type Profile = {
  id: string; prenom: string; nom: string; ville: string;
  sport_principal: string; niveau: string; avatar_url?: string;
};
type Sortie = {
  id: string; titre: string; sport: string; distance: string; elevation: string; date_sortie: string;
};
type Props = { userId: string; onBack: () => void; };

// État de la relation de partenariat entre l'utilisateur courant et ce profil
type PartnerState =
  | 'none'          // aucune relation
  | 'sent'          // j'ai envoyé une demande (en attente)
  | 'received'      // cette personne m'a envoyé une demande
  | 'partners';     // on est partenaires

export default function PublicProfileScreen({ userId, onBack }: Props) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [sorties, setSorties] = useState<Sortie[]>([]);
  const [loading, setLoading] = useState(true);
  const [isBlocked, setIsBlocked] = useState(false);
  const [isOwnProfile, setIsOwnProfile] = useState(false);
  const [partnerState, setPartnerState] = useState<PartnerState>('none');
  const [partnerLoading, setPartnerLoading] = useState(false);
  const [partnersCount, setPartnersCount] = useState(0);
  const [openDirectChat, setOpenDirectChat] = useState(false);

  useEffect(() => { fetchProfile(); fetchSorties(); checkIfBlocked(); checkPartnership(); fetchPartnersCount(); }, []);

  const fetchProfile = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    setIsOwnProfile(user?.id === userId);
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
    if (data) setProfile(data);
    setLoading(false);
  };

  const fetchSorties = async () => {
    const { data } = await supabase
      .from('sorties')
      .select('id, titre, sport, distance, elevation, date_sortie')
      .eq('createur_id', userId)
      .order('created_at', { ascending: false })
    setSorties(data || []);
  };

  const checkIfBlocked = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { data } = await supabase
      .from('blocked_users')
      .select('id')
      .eq('blocker_id', user.id)
      .eq('blocked_id', userId)
      .maybeSingle();
    setIsBlocked(!!data);
  };

  // ─── Partenariat ───────────────────────────────────────────────────────────

  // Détermine l'état de la relation entre l'utilisateur courant et ce profil
  const checkPartnership = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user || user.id === userId) return;

    // Cherche une relation dans les deux sens
    const { data } = await supabase
      .from('partnerships')
      .select('requester_id, addressee_id, status')
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${userId}),and(requester_id.eq.${userId},addressee_id.eq.${user.id})`)
      .maybeSingle();

    if (!data) { setPartnerState('none'); return; }

    if (data.status === 'accepted') {
      setPartnerState('partners');
    } else if (data.requester_id === user.id) {
      setPartnerState('sent');       // j'ai demandé, en attente
    } else {
      setPartnerState('received');   // on m'a demandé
    }
  };

  // Compte le nombre de partenaires de ce profil (relations acceptées)
  const fetchPartnersCount = async () => {
    const { count } = await supabase
      .from('partnerships')
      .select('id', { count: 'exact', head: true })
      .eq('status', 'accepted')
      .or(`requester_id.eq.${userId},addressee_id.eq.${userId}`);
    setPartnersCount(count || 0);
  };

  // Envoyer une demande de partenariat
  const sendRequest = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setPartnerLoading(true);
    const { error } = await supabase
      .from('partnerships')
      .insert({ requester_id: user.id, addressee_id: userId, status: 'pending' });
    setPartnerLoading(false);
    if (error) {
      Alert.alert('Erreur', "Impossible d'envoyer la demande.");
      return;
    }
    setPartnerState('sent');
  };

  // Annuler une demande que j'ai envoyée
  const cancelRequest = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setPartnerLoading(true);
    const { error } = await supabase
      .from('partnerships')
      .delete()
      .eq('requester_id', user.id)
      .eq('addressee_id', userId);
    setPartnerLoading(false);
    if (error) {
      Alert.alert('Erreur', "Impossible d'annuler la demande.");
      return;
    }
    setPartnerState('none');
  };

  // Accepter une demande reçue
  const acceptRequest = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setPartnerLoading(true);
    const { error } = await supabase
      .from('partnerships')
      .update({ status: 'accepted', updated_at: new Date().toISOString() })
      .eq('requester_id', userId)
      .eq('addressee_id', user.id);
    setPartnerLoading(false);
    if (error) {
      Alert.alert('Erreur', "Impossible d'accepter la demande.");
      return;
    }
    setPartnerState('partners');
    fetchPartnersCount();
  };

  // Refuser une demande reçue
  const declineRequest = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setPartnerLoading(true);
    const { error } = await supabase
      .from('partnerships')
      .delete()
      .eq('requester_id', userId)
      .eq('addressee_id', user.id);
    setPartnerLoading(false);
    if (error) {
      Alert.alert('Erreur', "Impossible de refuser la demande.");
      return;
    }
    setPartnerState('none');
  };

  // Retirer un partenaire existant
  const removePartner = () => {
    Alert.alert(
      'Retirer ce partenaire',
      `${profile?.prenom} ne sera plus ton partenaire.`,
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Retirer',
          style: 'destructive',
          onPress: async () => {
            const { data: { user } } = await supabase.auth.getUser();
            if (!user) return;
            setPartnerLoading(true);
            const { error } = await supabase
              .from('partnerships')
              .delete()
              .or(`and(requester_id.eq.${user.id},addressee_id.eq.${userId}),and(requester_id.eq.${userId},addressee_id.eq.${user.id})`);
            setPartnerLoading(false);
            if (error) {
              Alert.alert('Erreur', "Impossible de retirer ce partenaire.");
              return;
            }
            setPartnerState('none');
            fetchPartnersCount();
          },
        },
      ]
    );
  };

  const handleToggleBlock = () => {
    if (isBlocked) {
      Alert.alert(
        'Débloquer',
        `Débloquer ${profile?.prenom} ? Cette personne pourra à nouveau te contacter et voir ton contenu.`,
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Débloquer', onPress: confirmUnblock },
        ]
      );
    } else {
      Alert.alert(
        'Bloquer cet utilisateur',
        `${profile?.prenom} ne pourra plus t'envoyer de messages et son contenu ne s'affichera plus dans ton fil.`,
        [
          { text: 'Annuler', style: 'cancel' },
          { text: 'Bloquer', style: 'destructive', onPress: confirmBlock },
        ]
      );
    }
  };

  const confirmBlock = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('blocked_users')
      .insert({ blocker_id: user.id, blocked_id: userId });
    if (error) {
      Alert.alert('Erreur', "Impossible de bloquer cet utilisateur.");
      return;
    }
    setIsBlocked(true);
    Alert.alert('Utilisateur bloqué', `${profile?.prenom} a été bloqué.`, [
      { text: 'OK', onPress: onBack },
    ]);
  };

  const confirmUnblock = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    const { error } = await supabase
      .from('blocked_users')
      .delete()
      .eq('blocker_id', user.id)
      .eq('blocked_id', userId);
    if (error) {
      Alert.alert('Erreur', "Impossible de débloquer cet utilisateur.");
      return;
    }
    setIsBlocked(false);
    Alert.alert('Utilisateur débloqué', '');
  };

  const initiales = profile
    ? `${profile.prenom?.[0] || ''}${profile.nom?.[0] || ''}`.toUpperCase()
    : '?';

  const sportKey = profile?.sport_principal || 'route';
  const mainColor = SPORT_COLORS[sportKey] || '#5B52F0';
  const mainBg = SPORT_BG[sportKey] || '#EEEDFE';
  const niveauConf = NIVEAU_CONFIG[profile?.niveau || 'intermediaire'];

  // Stats calculées
  const kmTotal = sorties.reduce((acc, s) => acc + (parseFloat(s.distance) || 0), 0);
  const kmTotalLabel = kmTotal > 0 ? `${Math.round(kmTotal)} km` : '—';

  // ─── Sépare les sorties à venir (publiques) des sorties passées (réservées aux partenaires) ─
  const isPast = (dateStr: string): boolean => {
    if (!dateStr) return false;
    const p = dateStr.split('/');
    if (p.length !== 3) return false;
    const d = new Date(parseInt(p[2]), parseInt(p[1]) - 1, parseInt(p[0]));
    d.setHours(0, 0, 0, 0);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return d < today;
  };

  const toDate = (dateStr: string): number => {
    if (!dateStr) return 0;
    const p = dateStr.split('/');
    if (p.length !== 3) return 0;
    return new Date(parseInt(p[2]), parseInt(p[1]) - 1, parseInt(p[0])).getTime();
  };

  const sortiesAVenir = sorties
    .filter(s => !isPast(s.date_sortie))
    .sort((a, b) => toDate(a.date_sortie) - toDate(b.date_sortie));
  const sortiesPassees = sorties
    .filter(s => isPast(s.date_sortie))
    .sort((a, b) => toDate(b.date_sortie) - toDate(a.date_sortie));

  // Le contenu passé est visible si on est partenaire ou sur son propre profil
  const canSeePast = isOwnProfile || partnerState === 'partners';

  if (loading) return (
    <SwipeBack onSwipeBack={onBack}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}><Text style={styles.backArrow}>←</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>Profil</Text>
          <View style={{ width: 36 }} />
        </View>
        <View style={styles.loadingWrap}><Text style={styles.loadingText}>Chargement...</Text></View>
      </View>
    </SwipeBack>
  );

  // Ouvre le chat privé avec ce partenaire
  if (openDirectChat && profile) {
    return (
      <DirectChatScreen
        partner={{ id: userId, prenom: profile.prenom, avatar_url: profile.avatar_url }}
        depuisProfil
        onBack={() => setOpenDirectChat(false)}
      />
    );
  }

  return (
    <SwipeBack onSwipeBack={onBack}>
      <View style={styles.container}>
        <View style={styles.header}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack}><Text style={styles.backArrow}>←</Text></TouchableOpacity>
          <Text style={styles.headerTitle}>Profil</Text>
          <View style={{ width: 36 }} />
        </View>

        <ScrollView contentContainerStyle={{ paddingBottom: 30 }}>

          {/* ─── Carte profil ──────────────────────────────────────────── */}
          <View style={[styles.profileCard, { borderColor: mainColor + '25' }]}>
            <View style={[styles.profileCardAccent, { backgroundColor: mainColor }]} />
            <View style={styles.profileCardInner}>
              <View style={[styles.avatarWrap, { borderColor: mainColor + '40', backgroundColor: mainBg }]}>
                {profile?.avatar_url ? (
                  <Image source={{ uri: profile.avatar_url }} style={styles.avatarImg} />
                ) : (
                  <Text style={[styles.avatarText, { color: mainColor }]}>{initiales}</Text>
                )}
              </View>
              <Text style={styles.profileName}>{profile?.prenom} {profile?.nom}</Text>
              <Text style={styles.locationText}>📍 {profile?.ville}</Text>

              <View style={styles.badgesRow}>
                <View style={[styles.badge, { backgroundColor: mainBg, borderColor: mainColor + '40' }]}>
                  <Text style={styles.badgeEmoji}>{SPORT_EMOJIS[sportKey]}</Text>
                  <Text style={[styles.badgeText, { color: mainColor }]}>{SPORT_LABELS[sportKey]}</Text>
                </View>
                {niveauConf && (
                  <View style={[styles.badge, { backgroundColor: niveauConf.bg, borderColor: niveauConf.color + '40' }]}>
                    <Text style={[styles.badgeText, { color: niveauConf.color }]}>📈 {profile?.niveau}</Text>
                  </View>
                )}
              </View>

              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={[styles.statVal, { color: mainColor }]}>{sorties.length}</Text>
                  <Text style={styles.statLabel}>Sorties</Text>
                </View>
                <View style={[styles.statDivider, { backgroundColor: mainColor + '20' }]} />
                <View style={styles.statItem}>
                  <Text style={[styles.statVal, { color: mainColor }]}>{kmTotalLabel}</Text>
                  <Text style={styles.statLabel}>km total</Text>
                </View>
                <View style={[styles.statDivider, { backgroundColor: mainColor + '20' }]} />
                <View style={styles.statItem}>
                  <Text style={[styles.statVal, { color: mainColor }]}>{partnersCount}</Text>
                  <Text style={styles.statLabel}>Partenaires</Text>
                </View>
              </View>

              {/* ─── Bouton partenaire ────────────────────────────────── */}
              {!isOwnProfile && !isBlocked && (
                <View style={styles.partnerBtnWrap}>
                  {partnerState === 'none' && (
                    <TouchableOpacity
                      style={[styles.partnerBtn, { backgroundColor: mainColor }, partnerLoading && { opacity: 0.6 }]}
                      onPress={sendRequest}
                      disabled={partnerLoading}
                      activeOpacity={0.85}
                    >
                      <Text style={styles.partnerBtnText}>+ Ajouter en partenaire</Text>
                    </TouchableOpacity>
                  )}

                  {partnerState === 'sent' && (
                    <TouchableOpacity
                      style={[styles.partnerBtnOutline, { borderColor: mainColor + '50' }, partnerLoading && { opacity: 0.6 }]}
                      onPress={cancelRequest}
                      disabled={partnerLoading}
                      activeOpacity={0.85}
                    >
                      <Text style={[styles.partnerBtnOutlineText, { color: mainColor }]}>⏳ Demande envoyée · Annuler</Text>
                    </TouchableOpacity>
                  )}

                  {partnerState === 'received' && (
                    <View style={styles.partnerReceivedRow}>
                      <TouchableOpacity
                        style={[styles.partnerBtn, { backgroundColor: mainColor, flex: 1 }, partnerLoading && { opacity: 0.6 }]}
                        onPress={acceptRequest}
                        disabled={partnerLoading}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.partnerBtnText}>✓ Accepter</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.partnerDeclineBtn, partnerLoading && { opacity: 0.6 }]}
                        onPress={declineRequest}
                        disabled={partnerLoading}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.partnerDeclineText}>Refuser</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {partnerState === 'partners' && (
                    <View style={styles.partnerRow}>
                      <TouchableOpacity
                        style={[styles.partnerMsgBtn, { backgroundColor: mainColor }]}
                        onPress={() => setOpenDirectChat(true)}
                        activeOpacity={0.85}
                      >
                        <Text style={styles.partnerMsgBtnText}>💬 Message</Text>
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[styles.partnerBtnOutline, { borderColor: mainColor + '50', backgroundColor: mainBg, flex: 1 }]}
                        onPress={removePartner}
                        disabled={partnerLoading}
                        activeOpacity={0.85}
                      >
                        <Text style={[styles.partnerBtnOutlineText, { color: mainColor }]}>🤝 Partenaires</Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </View>
          </View>

          {/* ─── Zone géographique ────────────────────────────────────── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Zone géographique</Text>
            <View style={[styles.infoCard, { borderColor: mainColor + '20' }]}>
              <View style={styles.infoRow}>
                <View style={[styles.infoIconWrap, { backgroundColor: mainColor + '15' }]}>
                  <Text style={{ fontSize: 17 }}>📍</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.infoMain, { color: mainColor }]}>{profile?.ville || '—'} & alentours</Text>
                  <Text style={styles.infoSub}>Rayon de 50 km</Text>
                </View>
              </View>
            </View>
          </View>

          {/* ─── Sorties à venir (publiques) ──────────────────────────── */}
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Sorties à venir</Text>
            {sortiesAVenir.length === 0 ? (
              <View style={styles.infoCard}>
                <Text style={styles.emptyText}>Aucune sortie à venir</Text>
              </View>
            ) : (
              sortiesAVenir.map(ride => {
                const rColor = SPORT_COLORS[ride.sport] || '#5B52F0';
                const rBg = SPORT_BG[ride.sport] || '#EEEDFE';
                return (
                  <View key={ride.id} style={[styles.rideItem, { borderColor: rColor + '25' }]}>
                    <View style={[styles.rideAccent, { backgroundColor: rColor }]} />
                    <View style={[styles.rideIcon, { backgroundColor: rBg }]}>
                      <Text style={{ fontSize: 18 }}>{SPORT_EMOJIS[ride.sport]}</Text>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rideName} numberOfLines={1}>{capitalize(ride.titre)}</Text>
                      <Text style={styles.rideDate}>{ride.date_sortie}</Text>
                      <View style={styles.rideStatsRow}>
                        <Text style={[styles.rideStat, { color: rColor }]}>📏 {ride.distance} km</Text>
                        <Text style={[styles.rideStat, { color: rColor }]}>⛰️ {ride.elevation} m</Text>
                      </View>
                    </View>
                  </View>
                );
              })
            )}
          </View>

          {/* ─── Sorties passées (réservées aux partenaires) ──────────── */}
          {sortiesPassees.length > 0 && (
            <View style={styles.section}>
              <Text style={styles.sectionTitle}>Historique des sorties</Text>

              {canSeePast ? (
                sortiesPassees.map(ride => {
                  const rColor = SPORT_COLORS[ride.sport] || '#5B52F0';
                  const rBg = SPORT_BG[ride.sport] || '#EEEDFE';
                  return (
                    <View key={ride.id} style={[styles.rideItem, { borderColor: rColor + '25', opacity: 0.85 }]}>
                      <View style={[styles.rideAccent, { backgroundColor: rColor }]} />
                      <View style={[styles.rideIcon, { backgroundColor: rBg }]}>
                        <Text style={{ fontSize: 18 }}>{SPORT_EMOJIS[ride.sport]}</Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.rideName} numberOfLines={1}>{capitalize(ride.titre)}</Text>
                        <Text style={styles.rideDate}>{ride.date_sortie}</Text>
                        <View style={styles.rideStatsRow}>
                          <Text style={[styles.rideStat, { color: rColor }]}>📏 {ride.distance} km</Text>
                          <Text style={[styles.rideStat, { color: rColor }]}>⛰️ {ride.elevation} m</Text>
                        </View>
                      </View>
                    </View>
                  );
                })
              ) : (
                <TouchableOpacity
                  style={[styles.lockedCard, { borderColor: mainColor + '30', backgroundColor: mainBg }]}
                  activeOpacity={partnerState === 'none' ? 0.85 : 1}
                  onPress={() => {
                    if (partnerState === 'none') sendRequest();
                  }}
                >
                  <Text style={styles.lockedEmoji}>🔒</Text>
                  <Text style={[styles.lockedCount, { color: mainColor }]}>
                    {sortiesPassees.length} sortie{sortiesPassees.length > 1 ? 's' : ''} passée{sortiesPassees.length > 1 ? 's' : ''}
                  </Text>
                  <Text style={styles.lockedHint}>
                    {partnerState === 'sent'
                      ? 'Demande envoyée · visible une fois partenaires'
                      : partnerState === 'received'
                      ? 'Accepte la demande pour voir son historique'
                      : `Deviens partenaire de ${profile?.prenom} pour voir son historique`}
                  </Text>
                </TouchableOpacity>
              )}
            </View>
          )}

          {/* ─── Modération ───────────────────────────────────────────── */}
          {!isOwnProfile && (
            <View style={styles.section}>
              <TouchableOpacity style={styles.blockBtn} onPress={handleToggleBlock}>
                <Text style={styles.blockText}>
                  {isBlocked ? '✅ Débloquer cet utilisateur' : '🚫 Bloquer cet utilisateur'}
                </Text>
              </TouchableOpacity>
            </View>
          )}

        </ScrollView>
      </View>
    </SwipeBack>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F3FF', paddingTop: 56 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, marginBottom: 12 },
  backBtn: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#EEEDFE', alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 18, color: '#5B52F0' },
  headerTitle: { fontSize: 16, fontWeight: '700', color: '#1a1a2e' },
  loadingWrap: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loadingText: { fontSize: 15, color: '#8888bb' },

  // ─── Carte profil ──────────────────────────────────────────────────────────
  profileCard: {
    backgroundColor: '#fff', marginHorizontal: 16, borderRadius: 18,
    borderWidth: 1, marginBottom: 14, overflow: 'hidden',
    shadowColor: '#5B52F0', shadowOpacity: 0.08, shadowOffset: { width: 0, height: 4 }, shadowRadius: 12, elevation: 4,
  },
  profileCardAccent: { height: 4, width: '100%' },
  profileCardInner: { padding: 20, alignItems: 'center' },
  avatarWrap: { width: 80, height: 80, borderRadius: 24, borderWidth: 3, alignItems: 'center', justifyContent: 'center', marginBottom: 12, overflow: 'hidden' },
  avatarImg: { width: 80, height: 80, borderRadius: 24 },
  avatarText: { fontSize: 28, fontWeight: '800' },
  profileName: { fontSize: 20, fontWeight: '800', color: '#1a1a2e', marginBottom: 4 },
  locationText: { fontSize: 13, color: '#8888bb', marginBottom: 12 },
  badgesRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap', justifyContent: 'center', marginBottom: 16 },
  badge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 12, paddingVertical: 5, borderRadius: 20, borderWidth: 1 },
  badgeEmoji: { fontSize: 13 },
  badgeText: { fontSize: 12, fontWeight: '700' },
  statsRow: { flexDirection: 'row', alignItems: 'center', width: '100%', justifyContent: 'center', gap: 20 },
  statItem: { alignItems: 'center', gap: 2 },
  statVal: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 11, color: '#8888bb' },
  statDivider: { width: 1, height: 30 },

  // ─── Bouton partenaire ──────────────────────────────────────────────────────
  partnerBtnWrap: { width: '100%', marginTop: 16 },
  partnerBtn: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center' },
  partnerBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  partnerBtnOutline: { borderRadius: 12, paddingVertical: 12, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, backgroundColor: '#fff' },
  partnerBtnOutlineText: { fontSize: 14, fontWeight: '700' },
  partnerReceivedRow: { flexDirection: 'row', gap: 8 },
  partnerDeclineBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5, borderColor: '#E8E6FF', backgroundColor: '#fff' },
  partnerDeclineText: { fontSize: 14, fontWeight: '600', color: '#8888bb' },
  partnerRow: { flexDirection: 'row', gap: 8 },
  partnerMsgBtn: { borderRadius: 12, paddingVertical: 12, paddingHorizontal: 18, alignItems: 'center', justifyContent: 'center' },
  partnerMsgBtnText: { color: '#fff', fontSize: 14, fontWeight: '700' },
  lockedCard: { borderRadius: 14, borderWidth: 1.5, padding: 20, alignItems: 'center', gap: 6 },
  lockedEmoji: { fontSize: 28, marginBottom: 2 },
  lockedCount: { fontSize: 16, fontWeight: '800' },
  lockedHint: { fontSize: 12, color: '#8888bb', textAlign: 'center', paddingHorizontal: 10 },

  // ─── Sections ──────────────────────────────────────────────────────────────
  section: { paddingHorizontal: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 13, fontWeight: '700', color: '#1a1a2e', marginBottom: 8 },
  infoCard: { backgroundColor: '#fff', borderRadius: 14, padding: 16, borderWidth: 1, borderColor: '#E8E6FF' },
  infoRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  infoIconWrap: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  infoMain: { fontSize: 14, fontWeight: '700' },
  infoSub: { fontSize: 12, color: '#8888bb', marginTop: 2 },
  emptyText: { fontSize: 13, color: '#8888bb', textAlign: 'center' },

  // ─── Ride items ────────────────────────────────────────────────────────────
  rideItem: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#fff', borderRadius: 14, borderWidth: 1,
    marginBottom: 8, overflow: 'hidden',
    shadowColor: '#5B52F0', shadowOpacity: 0.04, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6, elevation: 2,
  },
  rideAccent: { width: 4, alignSelf: 'stretch' },
  rideIcon: { width: 40, height: 40, borderRadius: 11, alignItems: 'center', justifyContent: 'center', marginLeft: 10, marginVertical: 12 },
  rideName: { fontSize: 13, fontWeight: '700', color: '#1a1a2e', paddingLeft: 10, paddingRight: 10, paddingTop: 12, marginBottom: 2 },
  rideDate: { fontSize: 11, color: '#8888bb', paddingLeft: 10 },
  rideStatsRow: { flexDirection: 'row', gap: 10, paddingLeft: 10, paddingBottom: 12, paddingTop: 4 },
  rideStat: { fontSize: 12, fontWeight: '600' },

  // ─── Modération ────────────────────────────────────────────────────────────
  blockBtn: { backgroundColor: '#fff', borderRadius: 12, padding: 14, alignItems: 'center', borderWidth: 1.5, borderColor: '#ffdddd' },
  blockText: { color: '#e05c3a', fontSize: 14, fontWeight: '600' },
});