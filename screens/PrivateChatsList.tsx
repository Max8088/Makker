import React, { useState, useEffect, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput, StyleSheet, Image,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { supabase } from '../lib/supabase';

type Partner = {
  id: string;
  prenom: string;
  nom: string;
  avatar_url?: string;
  sport_principal?: string;
  lastMessage?: string | null;
  lastMessageAt?: string | null;
  unreadCount: number;
};

type Props = {
  onOpenChat: (partner: { id: string; prenom: string; nom: string; avatar_url?: string }) => void;
};

const SPORT_EMOJIS: { [key: string]: string } = {
  route: '🚴', vtt: '🚵', trail: '🏔️', running: '🏃',
};

export default function PrivateChatsList({ onOpenChat }: Props) {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const fetchPartners = async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { setLoading(false); return; }

    // 1. Récupère toutes les relations acceptées (dans les deux sens)
    const { data: partnerships } = await supabase
      .from('partnerships')
      .select('requester_id, addressee_id')
      .eq('status', 'accepted')
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    if (!partnerships || partnerships.length === 0) {
      setPartners([]);
      setLoading(false);
      return;
    }

    // L'ID du partenaire = l'autre personne dans chaque relation
    const partnerIds = partnerships.map(p =>
      p.requester_id === user.id ? p.addressee_id : p.requester_id
    );

    // 2. Récupère les profils de ces partenaires
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, prenom, nom, avatar_url, sport_principal')
      .in('id', partnerIds);

    // 3. Récupère les derniers messages échangés avec chaque partenaire
    const { data: messages } = await supabase
      .from('direct_messages')
      .select('sender_id, receiver_id, contenu, media_type, created_at, deleted')
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order('created_at', { ascending: false });

    // 4. Récupère les dernières lectures pour calculer les non-lus
    const { data: reads } = await supabase
      .from('direct_reads')
      .select('partner_id, last_read_at')
      .eq('user_id', user.id);

    const readMap: { [id: string]: string } = {};
    (reads || []).forEach(r => { readMap[r.partner_id] = r.last_read_at; });

    // Construit la liste enrichie
    const enriched: Partner[] = (profiles || []).map(prof => {
      // Messages échangés avec ce partenaire précis
      const msgsWithPartner = (messages || []).filter(m =>
        (m.sender_id === user.id && m.receiver_id === prof.id) ||
        (m.sender_id === prof.id && m.receiver_id === user.id)
      );

      const lastMsg = msgsWithPartner[0]; // déjà trié desc
      const lastRead = readMap[prof.id];

      // Compte les messages non lus (envoyés par le partenaire, après la dernière lecture)
      const unreadCount = msgsWithPartner.filter(m =>
        m.sender_id === prof.id &&
        !m.deleted &&
        (!lastRead || new Date(m.created_at) > new Date(lastRead))
      ).length;

      let preview: string | null = null;
      if (lastMsg) {
        if (lastMsg.deleted) preview = 'Message supprimé';
        else if (lastMsg.media_type === 'image') preview = '📷 Photo';
        else if (lastMsg.media_type === 'video') preview = '🎥 Vidéo';
        else preview = lastMsg.contenu;
      }

      return {
        id: prof.id,
        prenom: prof.prenom,
        nom: prof.nom,
        avatar_url: prof.avatar_url,
        sport_principal: prof.sport_principal,
        lastMessage: preview,
        lastMessageAt: lastMsg?.created_at || null,
        unreadCount,
      };
    });

    // Tri : ceux avec conversation d'abord (par date récente), puis les autres par prénom
    enriched.sort((a, b) => {
      if (a.lastMessageAt && b.lastMessageAt) {
        return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
      }
      if (a.lastMessageAt && !b.lastMessageAt) return -1;
      if (!a.lastMessageAt && b.lastMessageAt) return 1;
      return a.prenom.localeCompare(b.prenom);
    });

    setPartners(enriched);
    setLoading(false);
  };

  useFocusEffect(
    useCallback(() => {
      fetchPartners();
    }, [])
  );

  const searchLower = search.trim().toLowerCase();
  const filtered = partners.filter(p =>
    !searchLower ||
    p.prenom.toLowerCase().includes(searchLower) ||
    p.nom.toLowerCase().includes(searchLower)
  );

  // Sépare ceux avec conversation active de ceux sans
  const withConvo = filtered.filter(p => p.lastMessageAt);
  const withoutConvo = filtered.filter(p => !p.lastMessageAt);

  const renderPartner = (partner: Partner) => {
    const initiales = `${partner.prenom?.[0] || ''}${partner.nom?.[0] || ''}`.toUpperCase();
    const hasUnread = partner.unreadCount > 0;

    return (
      <TouchableOpacity
        key={partner.id}
        style={[styles.partnerItem, hasUnread && styles.partnerItemUnread]}
        onPress={() => onOpenChat(partner)}
        activeOpacity={0.85}
      >
        <View style={styles.avatarWrap}>
          {partner.avatar_url ? (
            <Image source={{ uri: partner.avatar_url }} style={styles.avatarImg} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Text style={styles.avatarInitials}>{initiales}</Text>
            </View>
          )}
          {partner.sport_principal && (
            <View style={styles.sportBadge}>
              <Text style={styles.sportBadgeText}>{SPORT_EMOJIS[partner.sport_principal]}</Text>
            </View>
          )}
        </View>

        <View style={styles.partnerInfo}>
          <Text style={[styles.partnerName, hasUnread && styles.partnerNameUnread]} numberOfLines={1}>
            {partner.prenom} {partner.nom}
          </Text>
          {partner.lastMessage ? (
            <Text style={[styles.partnerPreview, hasUnread && styles.partnerPreviewUnread]} numberOfLines={1}>
              {partner.lastMessage}
            </Text>
          ) : (
            <Text style={styles.partnerPreviewEmpty}>Démarre la conversation</Text>
          )}
        </View>

        {hasUnread && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>
              {partner.unreadCount > 9 ? '9+' : partner.unreadCount}
            </Text>
          </View>
        )}
      </TouchableOpacity>
    );
  };

  return (
    <View style={{ flex: 1 }}>
      <View style={styles.searchWrap}>
        <Text style={styles.searchIcon}>🔍</Text>
        <TextInput
          style={styles.searchInput}
          placeholder="Rechercher un partenaire..."
          placeholderTextColor="#bbbbdd"
          value={search}
          onChangeText={setSearch}
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Text style={styles.searchClear}>✕</Text>
          </TouchableOpacity>
        )}
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 10 }}>
        {loading ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyText}>Chargement...</Text>
          </View>
        ) : partners.length === 0 ? (
          <View style={styles.emptyWrap}>
            <Text style={styles.emptyEmoji}>🤝</Text>
            <Text style={styles.emptyText}>Aucun partenaire</Text>
            <Text style={styles.emptySub}>Ajoute des partenaires depuis leur profil pour discuter en privé !</Text>
          </View>
        ) : filtered.length === 0 ? (
          <Text style={styles.noResultText}>Aucun partenaire pour "{search}"</Text>
        ) : (
          <>
            {withConvo.map(renderPartner)}

            {withoutConvo.length > 0 && (
              <>
                {withConvo.length > 0 && (
                  <Text style={styles.sectionLabel}>Autres partenaires</Text>
                )}
                {withoutConvo.map(renderPartner)}
              </>
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  searchWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: '#fff', borderRadius: 12,
    borderWidth: 1.5, borderColor: '#DDD8FF',
    paddingHorizontal: 12, paddingVertical: 10,
  },
  searchIcon: { fontSize: 14 },
  searchInput: { flex: 1, fontSize: 13, color: '#1a1a2e' },
  searchClear: { fontSize: 14, color: '#8888bb', paddingHorizontal: 4 },

  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 60, gap: 8 },
  emptyEmoji: { fontSize: 40, marginBottom: 4 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#8888bb' },
  emptySub: { fontSize: 13, color: '#bbbbdd', textAlign: 'center', paddingHorizontal: 32 },
  noResultText: { fontSize: 13, color: '#8888bb', textAlign: 'center', paddingTop: 20 },
  sectionLabel: { fontSize: 12, fontWeight: '700', color: '#8888bb', marginTop: 8, marginBottom: 2, paddingHorizontal: 4 },

  partnerItem: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: '#fff', borderRadius: 16, padding: 12,
    borderWidth: 1, borderColor: '#E8E6FF',
    shadowColor: '#5B52F0', shadowOpacity: 0.06, shadowOffset: { width: 0, height: 3 }, shadowRadius: 8, elevation: 3,
  },
  partnerItemUnread: { borderColor: '#5B52F0', borderWidth: 1.5 },
  avatarWrap: { width: 48, height: 48 },
  avatarImg: { width: 48, height: 48, borderRadius: 14 },
  avatarPlaceholder: { width: 48, height: 48, borderRadius: 14, backgroundColor: '#5B52F0', alignItems: 'center', justifyContent: 'center' },
  avatarInitials: { fontSize: 16, fontWeight: '700', color: '#fff' },
  sportBadge: {
    position: 'absolute', bottom: -2, right: -2,
    width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff',
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 1, borderColor: '#E8E6FF',
  },
  sportBadgeText: { fontSize: 10 },
  partnerInfo: { flex: 1, gap: 3 },
  partnerName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  partnerNameUnread: { fontWeight: '800' },
  partnerPreview: { fontSize: 12, color: '#8888bb' },
  partnerPreviewUnread: { color: '#5a5a7a', fontWeight: '600' },
  partnerPreviewEmpty: { fontSize: 12, color: '#bbbbdd', fontStyle: 'italic' },
  unreadBadge: {
    minWidth: 22, height: 22, borderRadius: 11,
    backgroundColor: '#e05c3a', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 6,
  },
  unreadBadgeText: { fontSize: 11, fontWeight: '800', color: '#fff' },
});