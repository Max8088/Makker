import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  TextInput,
  StyleSheet,
  KeyboardAvoidingView,
  Platform,
  Image,
  Alert,
  Modal,
  Dimensions,
  Keyboard,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { supabase } from '../lib/supabase';

import { useFocusEffect } from '@react-navigation/native';
import PublicProfileScreen from './PublicProfileScreen';
import RideDetailScreen from './RideDetailScreen';
import SwipeBack from '../components/SwipeBack';
import PrivateChatsList from './PrivateChatsList';
import DirectChatScreen from './DirectChatScreen';

const SPORT_COLORS: { [key: string]: string } = {
  route: '#4F46E5',
  vtt: '#F59F00',
  trail: '#2D6A4F',
  running: '#610230',
};

const SPORT_BG: { [key: string]: string } = {
  route: '#EEF2FF',
  vtt: '#FFFBEB',
  trail: '#F0FDF4',
  running: '#F9F0F4',
};

const SPORT_EMOJIS: { [key: string]: string } = {
  route: '🚴',
  vtt: '🚵',
  trail: '🏔️',
  running: '🏃',
};

const SYSTEM_USER_ID = '00000000-0000-0000-0000-000000000000';
const MEDIA_BUCKET = 'ride-media';

// ─── Affiche l'heure seulement si >5min depuis le message précédent du même auteur ─
const shouldShowTime = (
  current: { user_id: string; created_at: string },
  previous: { user_id: string; created_at: string } | undefined
): boolean => {
  if (!previous) return true;
  if (previous.user_id !== current.user_id) return true;
  const diffMs = new Date(current.created_at).getTime() - new Date(previous.created_at).getTime();
  return diffMs > 5 * 60 * 1000;
};

// ─── Helper : est-ce que la sortie est passée ? ───────────────────────────────
const isSortiePassed = (dateSortie: string): boolean => {
  if (!dateSortie) return false;

  const parts = dateSortie.split('/');
  if (parts.length !== 3) return false;

  const d = new Date(
    parseInt(parts[2], 10),
    parseInt(parts[1], 10) - 1,
    parseInt(parts[0], 10)
  );
  d.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  return d < today;
};

const getExtensionFromUri = (uri: string, type: 'image' | 'video') => {
  const cleanUri = uri.split('?')[0];
  const rawExt = cleanUri.split('.').pop()?.toLowerCase();

  if (!rawExt || rawExt.length > 5) {
    return type === 'image' ? 'jpg' : 'mp4';
  }

  if (rawExt === 'jpeg') return 'jpg';
  return rawExt;
};

const getMimeType = (ext: string, type: 'image' | 'video') => {
  if (type === 'image') {
    if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
    if (ext === 'png') return 'image/png';
    if (ext === 'webp') return 'image/webp';
    if (ext === 'heic') return 'image/heic';
    return 'image/jpeg';
  }

  if (ext === 'mov') return 'video/quicktime';
  if (ext === 'm4v') return 'video/x-m4v';
  return 'video/mp4';
};

type Sortie = {
  id: string;
  titre: string;
  sport: string;
  distance: string;
  elevation: string;
  allure: string;
  lieu: string;
  lieu_rencontre: string;
  date_sortie: string;
  heure: string;
  participants_max: number;
  niveau: string;
  description: string;
  createur_id: string;
};

type SortieLight = {
  id: string;
  titre: string;
  sport: string;
  date_sortie?: string;
};

type SortieWithMeta = SortieLight & {
  unreadCount: number;
  lastMessageAt: string | null;
  participantNames: string[];
};

type Message = {
  id: string;
  sortie_id: string;
  user_id: string;
  contenu: string;
  created_at: string;
  media_url?: string | null;
  media_type?: 'image' | 'video' | null;
  deleted?: boolean;
};

type Profile = {
  id: string;
  prenom: string;
  nom: string;
  avatar_url?: string;
};

// ─── Messages "X a rejoint l'aventure" — préfixe technique repérable ─────────
const JOIN_MESSAGE_PREFIX = '__JOIN__';

type Props = { onConversationsUpdated?: () => void };

export default function MessagesScreen({ onConversationsUpdated }: Props) {
  const [sorties, setSorties] = useState<SortieWithMeta[]>([]);
  const [search, setSearch] = useState('');
  const [showFinishedFolder, setShowFinishedFolder] = useState(false);
  const [openChat, setOpenChat] = useState<SortieLight | null>(null);
  const [fullSortie, setFullSortie] = useState<Sortie | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [profiles, setProfiles] = useState<{ [userId: string]: Profile }>({});
  const [newMessage, setNewMessage] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState<string | null>(null);
  const [showRideDetail, setShowRideDetail] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'groupes' | 'prive'>('groupes');
  const [openDirectChat, setOpenDirectChat] = useState<{ id: string; prenom: string; nom: string; avatar_url?: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const knownParticipantIds = useRef<{ [sortieId: string]: Set<string> }>({});

  // ─── Auto-scroll quand le clavier s'ouvre ──────────────────────────────────
  // keyboardDidShow se déclenche APRÈS la fin de l'animation native du clavier,
  // donc le ScrollView a déjà sa hauteur finale au moment où on scroll.
  useEffect(() => {
    const didShowSub = Keyboard.addListener('keyboardDidShow', () => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });

    return () => {
      didShowSub.remove();
    };
  }, []);

  const fetchUser = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user) setUserId(user.id);
    } catch (e) {
      console.error('Erreur fetchUser:', e);
    }
  };

  // ─── Récupère les sorties + métadonnées (non-lus, dernier message, participants) ─
  const fetchSorties = async () => {
    try {
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) return;

    const { data: creees } = await supabase
      .from('sorties')
      .select('id, titre, sport, date_sortie')
      .eq('createur_id', user.id);

    const { data: participations } = await supabase
      .from('participations')
      .select('sortie_id')
      .eq('user_id', user.id);

    const sortieIds = (participations || []).map((p) => p.sortie_id);
    const filteredIds = sortieIds.filter(
      (id) => !(creees || []).find((s) => s.id === id)
    );

    let rejointes: SortieLight[] = [];

    if (filteredIds.length > 0) {
      const { data } = await supabase
        .from('sorties')
        .select('id, titre, sport, date_sortie')
        .in('id', filteredIds);

      rejointes = data || [];
    }

    const allSorties: SortieLight[] = [...(creees || []), ...rejointes];

    if (allSorties.length === 0) {
      setSorties([]);
      return;
    }

    const allIds = allSorties.map((s) => s.id);

    // Dernière lecture par conversation
    const { data: reads } = await supabase
      .from('conversation_reads')
      .select('sortie_id, last_read_at')
      .eq('user_id', user.id)
      .in('sortie_id', allIds);

    const readMap: { [sortieId: string]: string } = {};
    (reads || []).forEach((r) => {
      readMap[r.sortie_id] = r.last_read_at;
    });

    // Tous les messages de ces conversations (pour compter les non-lus + dernier message)
    const { data: allMessages } = await supabase
      .from('messages')
      .select('sortie_id, created_at, user_id')
      .in('sortie_id', allIds)
      .eq('deleted', false)
      .order('created_at', { ascending: false });

    const metaBySortie: { [sortieId: string]: { unreadCount: number; lastMessageAt: string | null } } = {};

    allIds.forEach((id) => {
      metaBySortie[id] = { unreadCount: 0, lastMessageAt: null };
    });

    (allMessages || []).forEach((m) => {
      const meta = metaBySortie[m.sortie_id];
      if (!meta) return;

      if (!meta.lastMessageAt) meta.lastMessageAt = m.created_at;

      const lastRead = readMap[m.sortie_id];
      const isUnread = m.user_id !== user.id && (!lastRead || new Date(m.created_at) > new Date(lastRead));
      if (isUnread) meta.unreadCount += 1;
    });

    // Noms des participants pour la recherche
    const { data: allParticipations } = await supabase
      .from('participations')
      .select('sortie_id, user_id')
      .in('sortie_id', allIds);

    const userIdsBySortie: { [sortieId: string]: string[] } = {};
    (allParticipations || []).forEach((p) => {
      if (!userIdsBySortie[p.sortie_id]) userIdsBySortie[p.sortie_id] = [];
      userIdsBySortie[p.sortie_id].push(p.user_id);
    });

    const allParticipantIds = [...new Set((allParticipations || []).map((p) => p.user_id))];

    let participantProfiles: { [id: string]: string } = {};
    if (allParticipantIds.length > 0) {
      const { data: profs } = await supabase
        .from('profiles')
        .select('id, prenom')
        .in('id', allParticipantIds);
      (profs || []).forEach((p) => {
        participantProfiles[p.id] = p.prenom || '';
      });
    }

    const merged: SortieWithMeta[] = allSorties.map((s) => ({
      ...s,
      unreadCount: metaBySortie[s.id]?.unreadCount || 0,
      lastMessageAt: metaBySortie[s.id]?.lastMessageAt || null,
      participantNames: (userIdsBySortie[s.id] || []).map((uid) => participantProfiles[uid] || ''),
    }));

    // Tri : dernier message en premier (les plus actives en haut)
    merged.sort((a, b) => {
      if (!a.lastMessageAt && !b.lastMessageAt) return 0;
      if (!a.lastMessageAt) return 1;
      if (!b.lastMessageAt) return -1;
      return new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime();
    });

    setSorties(merged);
    } catch (e) {
      console.error('Erreur fetchSorties:', e);
    }
  };

  const fetchFullSortie = async (sortieId: string) => {
    const { data } = await supabase
      .from('sorties')
      .select('*')
      .eq('id', sortieId)
      .single();

    if (data) setFullSortie(data);
  };

  useEffect(() => {
    fetchUser();
  }, []);

  useFocusEffect(
    useCallback(() => {
      fetchSorties();
    }, [])
  );

  const loadProfiles = async (msgs: Message[]) => {
    const unknownIds = [...new Set(msgs.map((m) => m.user_id))].filter(
      (id) => id !== SYSTEM_USER_ID && !profiles[id]
    );

    if (unknownIds.length === 0) return;

    const { data } = await supabase
      .from('profiles')
      .select('id, prenom, nom, avatar_url')
      .in('id', unknownIds);

    if (data) {
      const map: { [id: string]: Profile } = {};
      data.forEach((p) => {
        map[p.id] = p;
      });
      setProfiles((prev) => ({ ...prev, ...map }));
    }
  };

  // ─── Message système post-sortie ─────────────────────────────────────────
  const checkAndInsertSystemMessage = async (
    sortie: SortieLight,
    msgs: Message[]
  ): Promise<boolean> => {
    if (!sortie.date_sortie || !isSortiePassed(sortie.date_sortie)) return false;

    const alreadyExists = msgs.some((m) => m.user_id === SYSTEM_USER_ID && !m.contenu.startsWith(JOIN_MESSAGE_PREFIX));
    if (alreadyExists) return false;

    const { error } = await supabase.from('messages').insert({
      sortie_id: sortie.id,
      user_id: SYSTEM_USER_ID,
      contenu:
        '🎉 La sortie est terminée ! Partagez vos photos et souvenirs avec le groupe !',
    });

    return !error;
  };

  // ─── Détecte les nouveaux participants et insère "X a rejoint l'aventure" ──
  const checkAndInsertJoinMessages = async (sortie: SortieLight) => {
    const { data: participations } = await supabase
      .from('participations')
      .select('user_id')
      .eq('sortie_id', sortie.id);

    const currentIds = new Set((participations || []).map((p) => p.user_id));
    const known = knownParticipantIds.current[sortie.id];

    if (!known) {
      // Première ouverture : on mémorise sans rien insérer
      knownParticipantIds.current[sortie.id] = currentIds;
      return;
    }

    const newcomers = [...currentIds].filter((id) => !known.has(id));
    knownParticipantIds.current[sortie.id] = currentIds;

    if (newcomers.length === 0) return;

    const { data: newProfiles } = await supabase
      .from('profiles')
      .select('id, prenom')
      .in('id', newcomers);

    for (const p of newProfiles || []) {
      await supabase.from('messages').insert({
        sortie_id: sortie.id,
        user_id: SYSTEM_USER_ID,
        contenu: `${JOIN_MESSAGE_PREFIX}${p.prenom} a rejoint l'aventure ! 🏁`,
      });
    }
  };

  const fetchMessages = async (sortie: SortieLight) => {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('sortie_id', sortie.id)
      .order('created_at', { ascending: true });

    if (!error && data) {
      const wasEmpty = data.length === 0;
      const inserted = await checkAndInsertSystemMessage(sortie, data);

      if (inserted || wasEmpty) {
        // Re-fetch pour récupérer le message système fraîchement inséré
        const { data: refreshed } = await supabase
          .from('messages')
          .select('*')
          .eq('sortie_id', sortie.id)
          .order('created_at', { ascending: true });

        const finalMsgs = refreshed || data;
        setMessages(finalMsgs);
        loadProfiles(finalMsgs);
      } else {
        setMessages(data);
        loadProfiles(data);
      }

      // Initialise le suivi des participants connus pour cette conversation
      const { data: participations } = await supabase
        .from('participations')
        .select('user_id')
        .eq('sortie_id', sortie.id);
      knownParticipantIds.current[sortie.id] = new Set((participations || []).map((p) => p.user_id));

      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 200);
    }
  };

  // ─── Marque la conversation comme lue (upsert dans conversation_reads) ─────
  const markAsRead = async (sortieId: string) => {
    if (!userId) return;
    await supabase
      .from('conversation_reads')
      .upsert(
        { sortie_id: sortieId, user_id: userId, last_read_at: new Date().toISOString() },
        { onConflict: 'sortie_id,user_id' }
      );
  };

  const closeChat = () => {
    if (openChat) markAsRead(openChat.id);
    setOpenChat(null);
    setFullSortie(null);
    setMessages([]);
    setShowRideDetail(false);
    supabase.getChannels().forEach((c) => supabase.removeChannel(c));
    fetchSorties();
    onConversationsUpdated?.();
  };

  const openChatWith = (sortie: SortieLight) => {
    setOpenChat(sortie);
    setMessages([]);
    fetchMessages(sortie);
    fetchFullSortie(sortie.id);
    markAsRead(sortie.id);

    const channelName = `room-${sortie.id}`;
    const existing = supabase
      .getChannels()
      .find((c) => c.topic === `realtime:${channelName}`);

    if (existing) supabase.removeChannel(existing);

    supabase
      .channel(channelName)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'messages',
          filter: `sortie_id=eq.${sortie.id}`,
        },
        (payload) => {
          const newMsg = payload.new as Message;
          setMessages((prev) => {
            // Évite les doublons : si le message existe déjà (optimistic update
            // déjà remplacé, ou même utilisateur ayant déjà reçu sa propre insertion)
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            const updated = [...prev, newMsg];
            loadProfiles(updated);
            return updated;
          });
          markAsRead(sortie.id);
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'participations',
          filter: `sortie_id=eq.${sortie.id}`,
        },
        () => {
          checkAndInsertJoinMessages(sortie);
        }
      )
      .subscribe();
  };

  const sendMessage = async () => {
    if (!newMessage.trim() || !openChat || !userId) return;

    const contenu = newMessage.trim();
    setNewMessage('');

    // Optimistic update : affiche le message immédiatement, sans attendre
    // la confirmation serveur ni le retour du canal Realtime.
    const tempId = `temp-${Date.now()}`;
    const optimisticMsg: Message = {
      id: tempId,
      sortie_id: openChat.id,
      user_id: userId,
      contenu,
      created_at: new Date().toISOString(),
    };

    setMessages((prev) => [...prev, optimisticMsg]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

    const { data: inserted, error } = await supabase
      .from('messages')
      .insert({
        sortie_id: openChat.id,
        user_id: userId,
        contenu,
      })
      .select()
      .single();

    if (error) {
      console.error('Send message error:', error);
      // Retire le message optimiste en cas d'échec
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      Alert.alert('Erreur', "Le message n'a pas pu être envoyé.");
      return;
    }

    // Remplace le message temporaire par la vraie ligne (avec le bon id)
    if (inserted) {
      setMessages((prev) =>
        prev.map((m) => (m.id === tempId ? (inserted as Message) : m))
      );
    }

    markAsRead(openChat.id);
  };

  // ─── Supprimer un message (auteur uniquement) ─────────────────────────────
  const handleDeleteMessage = (msg: Message) => {
    Alert.alert('Supprimer ce message', 'Le message sera remplacé par "Message supprimé".', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase
            .from('messages')
            .update({ deleted: true })
            .eq('id', msg.id);
          if (!error) {
            setMessages(prev =>
              prev.map(m => m.id === msg.id ? { ...m, deleted: true } : m)
            );
          } else {
            Alert.alert('Erreur', error.message);
          }
        },
      },
    ]);
  };
// ─── Signaler un message ──────────────────────────────────────────────────
const handleReportMessage = (msg: Message) => {
  Alert.alert(
    'Signaler ce message',
    'Pourquoi signales-tu ce contenu ?',
    [
      { text: 'Contenu offensant', onPress: () => submitReport(msg, 'Contenu offensant') },
      { text: 'Harcèlement', onPress: () => submitReport(msg, 'Harcèlement') },
      { text: 'Spam', onPress: () => submitReport(msg, 'Spam') },
      { text: 'Autre', onPress: () => submitReport(msg, 'Autre') },
      { text: 'Annuler', style: 'cancel' },
    ]
  );
};

const submitReport = async (msg: Message, reason: string) => {
  if (!userId) return;
  const { error } = await supabase.from('reports').insert({
    reporter_id: userId,
    message_id: msg.id,
    sortie_id: msg.sortie_id,
    reported_user_id: msg.user_id,
    reason,
  });
  if (error) {
    Alert.alert('Erreur', "Le signalement n'a pas pu être envoyé.");
    return;
  }
  Alert.alert(
    'Signalement envoyé',
    'Merci. Notre équipe examinera ce contenu sous 24 h et prendra les mesures nécessaires.'
  );
};
  // ─── Quitter la conversation (participant uniquement) ─────────────────────
  const handleLeaveConversation = () => {
    if (!openChat || !userId) return;
    Alert.alert(
      'Quitter la conversation',
      "Tu ne verras plus cette conversation dans tes messages. Tu pourras la retrouver uniquement si tu rejoins à nouveau la sortie.",
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Quitter',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('participations')
                .delete()
                .eq('sortie_id', openChat.id)
                .eq('user_id', userId);

              if (error) throw error;

              closeChat();
              await fetchSorties();

              Alert.alert('Conversation quittée', 'Tu as quitté cette conversation.');
            } catch (error) {
              console.error('Leave conversation error:', error);
              Alert.alert('Erreur', "Impossible de quitter la conversation.");
            }
          },
        },
      ]
    );
  };

  // ─── Supprimer la sortie (créateur uniquement) ────────────────────────────
  const handleDeleteSortie = () => {
    if (!openChat) return;
    Alert.alert(
      'Supprimer la sortie',
      'La sortie et toutes ses conversations seront supprimées définitivement.',
      [
        { text: 'Annuler', style: 'cancel' },
        {
          text: 'Supprimer',
          style: 'destructive',
          onPress: async () => {
            await supabase.from('sorties').delete().eq('id', openChat.id);
            closeChat();
            fetchSorties();
          },
        },
      ]
    );
  };

  // ─── Envoi de média ───────────────────────────────────────────────────────
  const handlePickMedia = () => {
    Alert.alert('Partager un média', 'Que veux-tu envoyer ?', [
      { text: 'Photo depuis la galerie', onPress: () => pickMedia('image', 'library') },
      { text: 'Prendre une photo', onPress: () => pickMedia('image', 'camera') },
      { text: 'Vidéo depuis la galerie', onPress: () => pickMedia('video', 'library') },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };

  const pickMedia = async (type: 'image' | 'video', source: 'library' | 'camera') => {
    if (!openChat || !userId) return;

    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission refusée', "Active l'accès à la caméra.");
        return;
      }
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') {
        Alert.alert('Permission refusée', "Active l'accès à la galerie.");
        return;
      }
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: type === 'image' ? ['images'] : ['videos'],
      quality: 0.8,
      allowsEditing: false,
      videoMaxDuration: 60,
    };

    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);

    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setUploadingMedia(true);

    try {
      const uri = asset.uri;
      const ext = getExtensionFromUri(uri, type);
      const fileName = `${openChat.id}/${userId}_${Date.now()}.${ext}`;
      const mimeType = getMimeType(ext, type);

      const formData = new FormData();
      formData.append('file', {
        uri,
        name: fileName.split('/').pop() || 'media',
        type: mimeType,
      } as any);

      const { data: { session } } = await supabase.auth.getSession();
      const accessToken = session?.access_token;

      if (!accessToken) throw new Error('No access token');

      const uploadResponse = await fetch(
        `https://cabsrxleafmowciqttmb.supabase.co/storage/v1/object/${MEDIA_BUCKET}/${fileName}`,
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${accessToken}`,
            'x-upsert': 'true',
          },
          body: formData,
        }
      );

      if (!uploadResponse.ok) {
        const errText = await uploadResponse.text();
        throw new Error(`Upload failed: ${errText}`);
      }

      const { data: publicUrlData } = supabase.storage
        .from(MEDIA_BUCKET)
        .getPublicUrl(fileName);

      const mediaUrl = publicUrlData.publicUrl;

      const { error: insertError } = await supabase.from('messages').insert({
        sortie_id: openChat.id,
        user_id: userId,
        contenu: type === 'image' ? '📷 Photo' : '🎥 Vidéo',
        media_url: mediaUrl,
        media_type: type,
      });

      if (insertError) throw insertError;

      markAsRead(openChat.id);
    } catch (e) {
      console.error('Upload error:', e);
      Alert.alert('Erreur', "Impossible d'envoyer le fichier.");
    } finally {
      setUploadingMedia(false);
    }
  };

  // ─── Téléchargement dans la galerie du téléphone ──────────────────────────
  const downloadMediaToGallery = async (
    mediaUrl: string,
    mediaType: 'image' | 'video' = 'image'
  ) => {
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();

      if (status !== 'granted') {
        Alert.alert(
          'Permission refusée',
          'Autorise l’accès à la galerie pour enregistrer le média.'
        );
        return;
      }

      const cleanUrl = mediaUrl.split('?')[0];
      const rawExt = cleanUrl.split('.').pop()?.toLowerCase();

      const validExt =
        rawExt && ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov'].includes(rawExt)
          ? rawExt
          : mediaType === 'video'
            ? 'mp4'
            : 'jpg';

      const localFileName = `makker_${Date.now()}.${validExt}`;
      const destinationFile = new File(Paths.cache, localFileName);
      const downloadedFile = await File.downloadFileAsync(mediaUrl, destinationFile);

      await MediaLibrary.createAssetAsync(downloadedFile.uri);

      Alert.alert(
        mediaType === 'video' ? 'Vidéo enregistrée' : 'Photo enregistrée',
        mediaType === 'video'
          ? 'La vidéo a été ajoutée à ta galerie.'
          : 'La photo a été ajoutée à ta galerie.'
      );
    } catch (error) {
      console.error('Download error:', error);
      Alert.alert('Erreur', "Impossible d'enregistrer le média.");
    }
  };

  const showMediaOptions = (
    mediaUrl: string,
    mediaType: 'image' | 'video' | null | undefined,
    msg?: Message
  ) => {
    const safeMediaType: 'image' | 'video' = mediaType === 'video' ? 'video' : 'image';

    const options: any[] = [
      {
        text: 'Enregistrer dans la galerie',
        onPress: () => downloadMediaToGallery(mediaUrl, safeMediaType),
      },
    ];

    if (msg && msg.user_id === userId) {
      options.push({
        text: 'Supprimer ce message',
        style: 'destructive',
        onPress: () => handleDeleteMessage(msg),
      });
    } else if (msg) {
      options.push({
        text: 'Signaler ce contenu',
        style: 'destructive',
        onPress: () => handleReportMessage(msg),
      });
    }

    options.push({ text: 'Annuler', style: 'cancel' });

    Alert.alert('Média', 'Que veux-tu faire ?', options);
  };

  if (showProfile) {
    return <PublicProfileScreen userId={showProfile} onBack={() => setShowProfile(null)} />;
  }

  // ── Chat privé 1-à-1 ouvert ────────────────────────────────────────────────
  if (openDirectChat) {
    return (
      <DirectChatScreen
        partner={openDirectChat}
        onBack={() => { setOpenDirectChat(null); onConversationsUpdated?.(); }}
      />
    );
  }

  if (showRideDetail && fullSortie) {
    return <RideDetailScreen sortie={fullSortie} onBack={() => setShowRideDetail(false)} />;
  }

  // ── Chat ouvert ────────────────────────────────────────────────────────────
  if (openChat) {
    const chatColor = SPORT_COLORS[openChat.sport] || '#5B52F0';
    const chatBg = SPORT_BG[openChat.sport] || '#EEEDFE';
    const isSortieTerminee = openChat.date_sortie
      ? isSortiePassed(openChat.date_sortie)
      : false;
    const isCreateur = fullSortie?.createur_id === userId;

    return (
      <SwipeBack onSwipeBack={closeChat}>
        <KeyboardAvoidingView
          style={styles.chatContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          keyboardVerticalOffset={0}
        >
          {/* Header chat */}
          <View style={styles.chatHeader}>
            <TouchableOpacity
              style={styles.backBtn}
              onPress={closeChat}
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Text style={styles.backArrow}>←</Text>
            </TouchableOpacity>

            <View style={[styles.chatIconWrap, { backgroundColor: chatBg }]}>
              <View style={[styles.chatAccent, { backgroundColor: chatColor }]} />
              <Text style={styles.chatIconEmoji}>{SPORT_EMOJIS[openChat.sport]}</Text>
            </View>

            <TouchableOpacity
              style={{ flex: 1 }}
              onPress={() => setShowRideDetail(true)}
              activeOpacity={0.8}
            >
              <Text style={styles.chatTitle} numberOfLines={1}>
                {openChat.titre}
              </Text>
              <Text style={[styles.chatSub, { color: chatColor }]}>
                {isSortieTerminee ? '✅ Sortie terminée' : 'Voir la sortie →'}
              </Text>
            </TouchableOpacity>

            {isCreateur ? (
              <TouchableOpacity
                style={styles.deleteSortieBtn}
                onPress={handleDeleteSortie}
                activeOpacity={0.85}
              >
                <Text style={styles.deleteSortieBtnText}>🗑 Supprimer</Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity
                style={styles.leaveBtn}
                onPress={handleLeaveConversation}
                activeOpacity={0.85}
              >
                <Text style={styles.leaveBtnText}>Quitter</Text>
              </TouchableOpacity>
            )}
          </View>

          {/* Messages */}
          <ScrollView
            ref={scrollRef}
            style={styles.messages}
            contentContainerStyle={{ padding: 14, gap: 10 }}
            onContentSizeChange={() => scrollRef.current?.scrollToEnd({ animated: true })}
          >
            {messages.length === 0 && (
              <View style={styles.emptyChatWrap}>
                <Text style={styles.emptyChatEmoji}>👋</Text>
                <Text style={styles.emptyChat}>Sois le premier à écrire !</Text>
              </View>
            )}

            {messages.map((msg, index) => {
              const previousMsg = messages[index - 1];
              const showTime = shouldShowTime(msg, previousMsg);

              // ─── Message système "X a rejoint l'aventure" ─────────────────
              if (msg.user_id === SYSTEM_USER_ID && msg.contenu.startsWith(JOIN_MESSAGE_PREFIX)) {
                const joinText = msg.contenu.replace(JOIN_MESSAGE_PREFIX, '');
                return (
                  <View key={msg.id} style={styles.joinMsgWrap}>
                    <View style={styles.joinMsgPill}>
                      <Text style={styles.joinMsgText}>{joinText}</Text>
                    </View>
                  </View>
                );
              }

              // ─── Message système fin de sortie ──────────────────────────
              if (msg.user_id === SYSTEM_USER_ID) {
                return (
                  <View key={msg.id} style={styles.systemMsgWrap}>
                    <View
                      style={[
                        styles.systemMsg,
                        { borderColor: chatColor + '40', backgroundColor: chatBg },
                      ]}
                    >
                      <Text style={[styles.systemMsgText, { color: chatColor }]}>
                        {msg.contenu}
                      </Text>
                      <Text style={[styles.systemMsgSub, { color: chatColor + '99' }]}>
                        Appuie sur 📷 pour partager tes photos !
                      </Text>
                    </View>
                  </View>
                );
              }

              const isMe = msg.user_id === userId;
              const time = showTime
                ? new Date(msg.created_at).toLocaleTimeString('fr-FR', {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : '';
              const author = profiles[msg.user_id];
              const initiales = author
                ? `${author.prenom?.[0] || ''}${author.nom?.[0] || ''}`.toUpperCase()
                : '?';

              return (
                <View key={msg.id} style={[styles.msgRow, isMe && styles.msgRowMe]}>
                  {!isMe && (
                    <TouchableOpacity
                      style={styles.msgAvatarWrap}
                      onPress={() => setShowProfile(msg.user_id)}
                      activeOpacity={0.7}
                    >
                      {author?.avatar_url ? (
                        <Image source={{ uri: author.avatar_url }} style={styles.msgAvatarImg} />
                      ) : (
                        <View style={[styles.msgAvatar, { backgroundColor: chatBg }]}>
                          <Text style={[styles.msgAvatarText, { color: chatColor }]}>
                            {initiales}
                          </Text>
                        </View>
                      )}
                    </TouchableOpacity>
                  )}

                  <View style={styles.msgCol}>
                    {!isMe && author && <Text style={styles.msgAuthor}>{author.prenom}</Text>}

                    {msg.deleted ? (
                      <>
                        <View style={[styles.bubble, styles.bubbleDeleted]}>
                          <Text style={styles.bubbleTextDeleted}>🚫 Message supprimé</Text>
                        </View>
                        {time && (
                          <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>{time}</Text>
                        )}
                      </>
                    ) : msg.media_url && msg.media_type === 'image' ? (
                      <View style={[styles.mediaBubble, isMe && { alignItems: 'flex-end' }]}>
                        <TouchableOpacity
                          activeOpacity={0.9}
                          onPress={() => setSelectedImage(msg.media_url!)}
                          onLongPress={() => showMediaOptions(msg.media_url!, 'image', msg)}
                        >
                          <Image
                            source={{ uri: msg.media_url }}
                            style={[styles.mediaImage, isMe && { borderColor: chatColor }]}
                            resizeMode="cover"
                            fadeDuration={0}
                            onLoad={() => { if (msg.media_url) Image.prefetch(msg.media_url); }}
                            onError={(e) => {
                              console.log(
                                'Erreur affichage image:',
                                e.nativeEvent.error,
                                msg.media_url
                              );
                            }}
                          />
                        </TouchableOpacity>
                        {time && (
                          <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>
                            {time}
                          </Text>
                        )}
                      </View>
                    ) : msg.media_url && msg.media_type === 'video' ? (
                      <View style={[styles.mediaBubble, isMe && { alignItems: 'flex-end' }]}>
                        <TouchableOpacity
                          activeOpacity={0.9}
                          onLongPress={() => showMediaOptions(msg.media_url!, 'video', msg)}
                        >
                          <View
                            style={[
                              styles.videoBubble,
                              isMe && { backgroundColor: chatColor, borderColor: chatColor },
                            ]}
                          >
                            <Text style={styles.videoIcon}>🎥</Text>
                            <Text style={[styles.videoText, isMe && { color: '#fff' }]}>
                              Vidéo
                            </Text>
                          </View>
                        </TouchableOpacity>
                        {time && (
                          <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>
                            {time}
                          </Text>
                        )}
                      </View>
                    ) : (
                      <>
                        <TouchableOpacity
                          activeOpacity={0.85}
                          onLongPress={() => {
                            if (isMe) {
                              handleDeleteMessage(msg);
                            } else {
                              Alert.alert('Message', 'Que veux-tu faire ?', [
                                { text: 'Signaler ce message', style: 'destructive', onPress: () => handleReportMessage(msg) },
                                { text: 'Voir le profil', onPress: () => setShowProfile(msg.user_id) },
                                { text: 'Annuler', style: 'cancel' },
                              ]);
                            }
                          }}
                        >
                          <View
                            style={[
                              styles.bubble,
                              isMe && {
                                backgroundColor: chatColor,
                                borderColor: chatColor,
                                borderBottomLeftRadius: 14,
                                borderBottomRightRadius: 4,
                              },
                            ]}
                          >
                            <Text style={[styles.bubbleText, isMe && styles.bubbleTextMe]}>
                              {msg.contenu}
                            </Text>
                          </View>
                        </TouchableOpacity>
                        {time && (
                          <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>
                            {time}
                          </Text>
                        )}
                      </>
                    )}
                  </View>
                </View>
              );
            })}
          </ScrollView>

          {/* Input */}
          <View style={styles.inputBar}>
            <TouchableOpacity
              style={[
                styles.mediaBtn,
                { backgroundColor: chatBg, borderColor: chatColor + '40' },
                uploadingMedia && { opacity: 0.5 },
              ]}
              onPress={handlePickMedia}
              disabled={uploadingMedia}
            >
              <Text style={styles.mediaBtnText}>{uploadingMedia ? '⏳' : '📷'}</Text>
            </TouchableOpacity>

            <TextInput
              style={styles.msgInput}
              placeholder="Message..."
              placeholderTextColor="#bbbbdd"
              value={newMessage}
              onChangeText={setNewMessage}
              onSubmitEditing={sendMessage}
            />

            <TouchableOpacity
              style={[styles.sendBtn, { backgroundColor: chatColor }]}
              onPress={sendMessage}
            >
              <Text style={styles.sendText}>↑</Text>
            </TouchableOpacity>
          </View>

          {selectedImage && (
            <Modal visible animationType="none" transparent statusBarTranslucent>
              <TouchableOpacity
                style={styles.lightboxOverlay}
                activeOpacity={1}
                onPress={() => setSelectedImage(null)}
              >
                <Image
                  source={{ uri: selectedImage }}
                  style={styles.lightboxImage}
                  resizeMode="contain"
                  fadeDuration={0}
                />
                <TouchableOpacity style={styles.lightboxClose} onPress={() => setSelectedImage(null)}>
                  <Text style={styles.lightboxCloseText}>✕</Text>
                </TouchableOpacity>
              </TouchableOpacity>
            </Modal>
          )}
        </KeyboardAvoidingView>
      </SwipeBack>
    );
  }

  // ── Liste des conversations ────────────────────────────────────────────────
  const searchLower = search.trim().toLowerCase();

  const matchesSearch = (s: SortieWithMeta) => {
    if (!searchLower) return true;
    if (s.titre.toLowerCase().includes(searchLower)) return true;
    return s.participantNames.some((n) => n.toLowerCase().includes(searchLower));
  };

  const activeSorties = sorties.filter(
    (s) => !(s.date_sortie && isSortiePassed(s.date_sortie)) && matchesSearch(s)
  );
  const finishedSorties = sorties.filter(
    (s) => s.date_sortie && isSortiePassed(s.date_sortie) && matchesSearch(s)
  );

  const renderConvItem = (sortie: SortieWithMeta) => {
    const color = SPORT_COLORS[sortie.sport] || '#5B52F0';
    const bg = SPORT_BG[sortie.sport] || '#EEEDFE';
    const passed = sortie.date_sortie ? isSortiePassed(sortie.date_sortie) : false;
    const hasUnread = sortie.unreadCount > 0;

    return (
      <TouchableOpacity
        key={sortie.id}
        style={[styles.convItem, hasUnread && styles.convItemUnread]}
        onPress={() => openChatWith(sortie)}
        activeOpacity={0.88}
      >
        <View style={[styles.convAccent, { backgroundColor: color }]} />
        <View style={[styles.convIconWrap, { backgroundColor: bg }]}>
          <Text style={styles.convEmoji}>{SPORT_EMOJIS[sortie.sport]}</Text>
        </View>

        <View style={styles.convInfo}>
          <Text style={[styles.convName, hasUnread && styles.convNameUnread]} numberOfLines={1}>
            {sortie.titre}
          </Text>
          <Text style={[styles.convSport, { color }]}>
            {passed
              ? '✅ Sortie terminée'
              : sortie.sport.charAt(0).toUpperCase() + sortie.sport.slice(1)}
          </Text>
        </View>

        {hasUnread && (
          <View style={styles.unreadBadge}>
            <Text style={styles.unreadBadgeText}>
              {sortie.unreadCount > 9 ? '9+' : sortie.unreadCount}
            </Text>
          </View>
        )}

        <View style={styles.convChevronWrap}>
          <Text style={[styles.convChevron, { color }]}>›</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.title}>Messages</Text>
        <Text style={styles.subtitle}>
          {activeTab === 'groupes' ? 'Tes groupes de sortie' : 'Tes conversations privées'}
        </Text>
      </View>

      {/* ─── Onglets Groupes / Privé ──────────────────────────────────────── */}
      <View style={styles.tabsRow}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'groupes' && styles.tabActive]}
          onPress={() => setActiveTab('groupes')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, activeTab === 'groupes' && styles.tabTextActive]}>
            💬 Groupes
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'prive' && styles.tabActive]}
          onPress={() => setActiveTab('prive')}
          activeOpacity={0.8}
        >
          <Text style={[styles.tabText, activeTab === 'prive' && styles.tabTextActive]}>
            🤝 Privé
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'prive' ? (
        <PrivateChatsList onOpenChat={(partner) => setOpenDirectChat(partner)} />
      ) : (
        <>
          <View style={styles.searchWrap}>
            <Text style={styles.searchIcon}>🔍</Text>
            <TextInput
              style={styles.searchInput}
              placeholder="Rechercher une sortie ou un participant..."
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

          <ScrollView style={styles.list} contentContainerStyle={{ padding: 16, paddingTop: 8, gap: 10 }}>
            {sorties.length === 0 ? (
              <View style={styles.emptyWrap}>
                <Text style={styles.emptyEmoji}>💬</Text>
                <Text style={styles.emptyText}>Aucune conversation</Text>
                <Text style={styles.emptySub}>Rejoins ou crée une sortie pour discuter !</Text>
              </View>
            ) : (
              <>
                {activeSorties.map(renderConvItem)}

                {activeSorties.length === 0 && searchLower && (
                  <Text style={styles.noResultText}>Aucun résultat pour "{search}"</Text>
                )}

                {finishedSorties.length > 0 && (
                  <View style={styles.finishedFolder}>
                    <View style={styles.finishedFolderHeader}>
                      <Text style={styles.finishedFolderIcon}>📁</Text>
                      <Text style={styles.finishedFolderTitle}>
                        Sorties terminées ({finishedSorties.length})
                      </Text>
                    </View>
                    <View style={{ gap: 10 }}>
                      {finishedSorties.map(renderConvItem)}
                    </View>
                  </View>
                )}
              </>
            )}
          </ScrollView>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F4F3FF', paddingTop: 56 },
  chatContainer: { flex: 1, backgroundColor: '#F4F3FF' },
  header: { paddingHorizontal: 20, marginBottom: 12 },
  tabsRow: {
    flexDirection: 'row', gap: 8,
    marginHorizontal: 20, marginBottom: 12,
    backgroundColor: '#EEEDFE', borderRadius: 12, padding: 4,
  },
  tab: { flex: 1, paddingVertical: 9, borderRadius: 9, alignItems: 'center' },
  tabActive: { backgroundColor: '#fff', shadowColor: '#5B52F0', shadowOpacity: 0.1, shadowRadius: 4, elevation: 2 },
  tabText: { fontSize: 13, fontWeight: '600', color: '#8888bb' },
  tabTextActive: { color: '#5B52F0', fontWeight: '800' },
  title: { fontSize: 30, fontWeight: '900', color: '#1a1a2e', letterSpacing: 0.5 },
  subtitle: { fontSize: 13, color: '#8888bb', marginTop: 2 },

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

  list: { flex: 1 },
  emptyWrap: { alignItems: 'center', justifyContent: 'center', paddingTop: 60, gap: 8 },
  emptyEmoji: { fontSize: 40, marginBottom: 4 },
  emptyText: { fontSize: 16, fontWeight: '700', color: '#8888bb' },
  emptySub: { fontSize: 13, color: '#bbbbdd', textAlign: 'center', paddingHorizontal: 32 },
  noResultText: { fontSize: 13, color: '#8888bb', textAlign: 'center', paddingTop: 20 },

  convItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#fff',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E8E6FF',
    overflow: 'hidden',
    shadowColor: '#5B52F0',
    shadowOpacity: 0.06,
    shadowOffset: { width: 0, height: 3 },
    shadowRadius: 8,
    elevation: 3,
  },
  convItemUnread: {
    borderColor: '#5B52F0',
    borderWidth: 1.5,
  },
  convAccent: { width: 4, alignSelf: 'stretch' },
  convIconWrap: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 12,
    marginVertical: 14,
  },
  convEmoji: { fontSize: 22 },
  convInfo: { flex: 1, paddingHorizontal: 12, paddingVertical: 14 },
  convName: { fontSize: 14, fontWeight: '700', color: '#1a1a2e', marginBottom: 3 },
  convNameUnread: { fontWeight: '800' },
  convSport: { fontSize: 11, fontWeight: '600' },
  unreadBadge: {
    minWidth: 22, height: 22, borderRadius: 11,
    backgroundColor: '#e05c3a', alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: 6, marginRight: 8,
  },
  unreadBadgeText: { fontSize: 11, fontWeight: '800', color: '#fff' },
  convChevronWrap: { paddingRight: 14 },
  convChevron: { fontSize: 24, fontWeight: '300' },

  finishedFolder: { marginTop: 8, gap: 10 },
  finishedFolderHeader: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 4, marginBottom: 2 },
  finishedFolderIcon: { fontSize: 15 },
  finishedFolderTitle: { fontSize: 13, fontWeight: '700', color: '#8888bb' },

  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingTop: 56,
    paddingBottom: 14,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#EEEDFE',
    shadowColor: '#5B52F0',
    shadowOpacity: 0.05,
    shadowOffset: { width: 0, height: 2 },
    shadowRadius: 6,
    elevation: 2,
  },
  backBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: '#EEEDFE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  backArrow: { fontSize: 18, color: '#5B52F0' },
  chatIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    flexDirection: 'row',
  },
  chatAccent: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 3 },
  chatIconEmoji: { fontSize: 18 },
  chatTitle: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  chatSub: { fontSize: 11, fontWeight: '600', marginTop: 1 },
  leaveBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FFE4E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  leaveBtnText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#E11D48',
  },
  deleteSortieBtn: {
    height: 34,
    paddingHorizontal: 10,
    borderRadius: 12,
    backgroundColor: '#FFF0F0',
    borderWidth: 1,
    borderColor: '#FFDDDD',
    alignItems: 'center',
    justifyContent: 'center',
  },
  deleteSortieBtnText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#e05c3a',
  },
  messages: { flex: 1 },
  emptyChatWrap: { alignItems: 'center', paddingTop: 40, gap: 8 },
  emptyChatEmoji: { fontSize: 32 },
  emptyChat: { textAlign: 'center', color: '#8888bb', fontSize: 13, fontWeight: '500' },

  // ─── Message "X a rejoint l'aventure" ───────────────────────────────────
  joinMsgWrap: { alignItems: 'center', marginVertical: 4 },
  joinMsgPill: {
    backgroundColor: '#EEEDFE',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: '#DDD8FF',
  },
  joinMsgText: { fontSize: 12, fontWeight: '700', color: '#5B52F0' },

  systemMsgWrap: { alignItems: 'center', marginVertical: 8 },
  systemMsg: {
    borderRadius: 14,
    borderWidth: 1.5,
    padding: 14,
    alignItems: 'center',
    maxWidth: '85%',
    gap: 4,
  },
  systemMsgText: { fontSize: 13, fontWeight: '700', textAlign: 'center' },
  systemMsgSub: { fontSize: 11, textAlign: 'center' },

  msgRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-end', marginBottom: 6 },
  msgRowMe: { flexDirection: 'row-reverse' },
  msgAvatarWrap: { flexShrink: 0 },
  msgAvatarImg: { width: 32, height: 32, borderRadius: 10 },
  msgAvatar: { width: 32, height: 32, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  msgAvatarText: { fontSize: 11, fontWeight: '700' },
  msgCol: { maxWidth: '75%' },
  msgAuthor: { fontSize: 11, fontWeight: '600', color: '#8888bb', marginBottom: 3, marginLeft: 2 },
  bubble: {
    backgroundColor: '#fff',
    borderRadius: 14,
    borderBottomLeftRadius: 4,
    padding: 10,
    borderWidth: 1,
    borderColor: '#DDD8FF',
  },
  bubbleText: { fontSize: 13, color: '#1a1a2e', lineHeight: 18 },
  bubbleTextMe: { color: '#fff' },
  msgTime: { fontSize: 10, color: '#bbbbdd', marginTop: 3 },

  mediaBubble: { gap: 3 },
  mediaImage: {
    width: 210,
    height: 210,
    borderRadius: 14,
    borderWidth: 2,
    borderColor: '#DDD8FF',
    backgroundColor: '#EEEDFE',
  },
  videoBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#fff',
    borderRadius: 14,
    borderBottomLeftRadius: 4,
    padding: 12,
    borderWidth: 1,
    borderColor: '#DDD8FF',
  },
  videoIcon: { fontSize: 20 },
  videoText: { fontSize: 13, fontWeight: '600', color: '#1a1a2e' },

  inputBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    paddingBottom: 16,
    backgroundColor: '#fff',
    borderTopWidth: 1,
    borderTopColor: '#EEEDFE',
  },
  mediaBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  mediaBtnText: { fontSize: 18 },
  msgInput: {
    flex: 1,
    backgroundColor: '#F4F3FF',
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: '#DDD8FF',
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 13,
    color: '#1a1a2e',
  },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 18, color: '#fff', fontWeight: '700' },
  bubbleDeleted: { backgroundColor: '#F4F3FF', borderColor: '#E8E6FF' },
  bubbleTextDeleted: { fontSize: 12, color: '#bbbbdd', fontStyle: 'italic' },
  lightboxOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxImage: {
    width: Dimensions.get('window').width,
    height: Dimensions.get('window').height * 0.85,
  },
  lightboxClose: {
    position: 'absolute',
    top: 56,
    right: 20,
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightboxCloseText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});