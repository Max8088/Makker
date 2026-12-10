import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  StyleSheet, KeyboardAvoidingView, Platform, Image, Alert, Modal, Dimensions, Keyboard,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { File, Paths } from 'expo-file-system';
import * as MediaLibrary from 'expo-media-library';
import { supabase } from '../lib/supabase';
import SwipeBack from '../components/SwipeBack';
import PublicProfileScreen from './PublicProfileScreen';

const MEDIA_BUCKET = 'ride-media';
const PRIMARY = '#5B52F0';
const PRIMARY_BG = '#EEEDFE';

type Partner = { id: string; prenom: string; nom: string; avatar_url?: string };

type DirectMessage = {
  id: string;
  sender_id: string;
  receiver_id: string;
  contenu: string;
  created_at: string;
  media_url?: string | null;
  media_type?: 'image' | 'video' | null;
  deleted?: boolean;
};

type Props = { partner: Partner; onBack: () => void; };

const shouldShowTime = (
  current: { sender_id: string; created_at: string },
  previous: { sender_id: string; created_at: string } | undefined
): boolean => {
  if (!previous) return true;
  if (previous.sender_id !== current.sender_id) return true;
  const diffMs = new Date(current.created_at).getTime() - new Date(previous.created_at).getTime();
  return diffMs > 5 * 60 * 1000;
};

const getExtensionFromUri = (uri: string, type: 'image' | 'video') => {
  const cleanUri = uri.split('?')[0];
  const rawExt = cleanUri.split('.').pop()?.toLowerCase();
  if (!rawExt || rawExt.length > 5) return type === 'image' ? 'jpg' : 'mp4';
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

export default function DirectChatScreen({ partner, onBack }: Props) {
  const [messages, setMessages] = useState<DirectMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [userId, setUserId] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [showProfile, setShowProfile] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    const didShowSub = Keyboard.addListener('keyboardDidShow', () => {
      scrollRef.current?.scrollToEnd({ animated: true });
    });
    return () => { didShowSub.remove(); };
  }, []);

  const markAsRead = async (uid: string) => {
    await supabase
      .from('direct_reads')
      .upsert(
        { user_id: uid, partner_id: partner.id, last_read_at: new Date().toISOString() },
        { onConflict: 'user_id,partner_id' }
      );
  };

  const fetchMessages = async (uid: string) => {
    const { data } = await supabase
      .from('direct_messages')
      .select('*')
      .or(`and(sender_id.eq.${uid},receiver_id.eq.${partner.id}),and(sender_id.eq.${partner.id},receiver_id.eq.${uid})`)
      .order('created_at', { ascending: true });

    setMessages(data || []);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: false }), 200);
  };

  const setup = useCallback(async () => {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    setUserId(user.id);
    await fetchMessages(user.id);
    await markAsRead(user.id);

    // Realtime : écoute les nouveaux messages de cette conversation
    const channelName = `dm-${[user.id, partner.id].sort().join('-')}`;
    const existing = supabase.getChannels().find(c => c.topic === `realtime:${channelName}`);
    if (existing) supabase.removeChannel(existing);

    supabase
      .channel(channelName)
      .on('postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'direct_messages' },
        (payload) => {
          const msg = payload.new as DirectMessage;
          // Ne garde que les messages de cette paire
          const isThisPair =
            (msg.sender_id === user.id && msg.receiver_id === partner.id) ||
            (msg.sender_id === partner.id && msg.receiver_id === user.id);
          if (!isThisPair) return;

          setMessages(prev => {
            if (prev.some(m => m.id === msg.id)) return prev;
            return [...prev, msg];
          });
          markAsRead(user.id);
          setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 100);
        }
      )
      .subscribe();
  }, [partner.id]);

  useEffect(() => {
    setup();
    return () => {
      supabase.getChannels().forEach(c => {
        if (c.topic.startsWith('realtime:dm-')) supabase.removeChannel(c);
      });
    };
  }, [setup]);

  const sendMessage = async () => {
    if (!newMessage.trim() || !userId) return;
    const contenu = newMessage.trim();
    setNewMessage('');

    const tempId = `temp-${Date.now()}`;
    const optimistic: DirectMessage = {
      id: tempId,
      sender_id: userId,
      receiver_id: partner.id,
      contenu,
      created_at: new Date().toISOString(),
    };
    setMessages(prev => [...prev, optimistic]);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 50);

    const { data: inserted, error } = await supabase
      .from('direct_messages')
      .insert({ sender_id: userId, receiver_id: partner.id, contenu })
      .select()
      .single();

    if (error) {
      setMessages(prev => prev.filter(m => m.id !== tempId));
      Alert.alert('Erreur', "Le message n'a pas pu être envoyé.");
      return;
    }
    if (inserted) {
      setMessages(prev => prev.map(m => (m.id === tempId ? (inserted as DirectMessage) : m)));
    }
    markAsRead(userId);
  };

  const handleDeleteMessage = (msg: DirectMessage) => {
    Alert.alert('Supprimer ce message', 'Le message sera remplacé par "Message supprimé".', [
      { text: 'Annuler', style: 'cancel' },
      {
        text: 'Supprimer',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase
            .from('direct_messages')
            .update({ deleted: true })
            .eq('id', msg.id);
          if (!error) {
            setMessages(prev => prev.map(m => m.id === msg.id ? { ...m, deleted: true } : m));
          } else {
            Alert.alert('Erreur', error.message);
          }
        },
      },
    ]);
  };

  // ─── Envoi média ────────────────────────────────────────────────────────────
  const handlePickMedia = () => {
    Alert.alert('Partager un média', 'Que veux-tu envoyer ?', [
      { text: 'Photo depuis la galerie', onPress: () => pickMedia('image', 'library') },
      { text: 'Prendre une photo', onPress: () => pickMedia('image', 'camera') },
      { text: 'Vidéo depuis la galerie', onPress: () => pickMedia('video', 'library') },
      { text: 'Annuler', style: 'cancel' },
    ]);
  };

  const pickMedia = async (type: 'image' | 'video', source: 'library' | 'camera') => {
    if (!userId) return;
    if (source === 'camera') {
      const { status } = await ImagePicker.requestCameraPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Permission refusée', "Active l'accès à la caméra."); return; }
    } else {
      const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Permission refusée', "Active l'accès à la galerie."); return; }
    }

    const options: ImagePicker.ImagePickerOptions = {
      mediaTypes: type === 'image' ? ['images'] : ['videos'],
      quality: 0.8, allowsEditing: false, videoMaxDuration: 60,
    };
    const result = source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
    if (result.canceled || !result.assets[0]) return;

    const asset = result.assets[0];
    setUploadingMedia(true);
    try {
      const uri = asset.uri;
      const ext = getExtensionFromUri(uri, type);
      const fileName = `dm/${userId}_${Date.now()}.${ext}`;
      const mimeType = getMimeType(ext, type);

      const formData = new FormData();
      formData.append('file', { uri, name: fileName.split('/').pop() || 'media', type: mimeType } as any);

      const { data: { session } } = await supabase.auth.getSession();
      const accessToken = session?.access_token;
      if (!accessToken) throw new Error('No access token');

      const uploadResponse = await fetch(
        `https://cabsrxleafmowciqttmb.supabase.co/storage/v1/object/${MEDIA_BUCKET}/${fileName}`,
        { method: 'POST', headers: { Authorization: `Bearer ${accessToken}`, 'x-upsert': 'true' }, body: formData }
      );
      if (!uploadResponse.ok) throw new Error('Upload failed');

      const { data: publicUrlData } = supabase.storage.from(MEDIA_BUCKET).getPublicUrl(fileName);
      const mediaUrl = publicUrlData.publicUrl;

      const { error: insertError } = await supabase.from('direct_messages').insert({
        sender_id: userId, receiver_id: partner.id,
        contenu: type === 'image' ? '📷 Photo' : '🎥 Vidéo',
        media_url: mediaUrl, media_type: type,
      });
      if (insertError) throw insertError;
      markAsRead(userId);
    } catch (e) {
      Alert.alert('Erreur', "Impossible d'envoyer le fichier.");
    } finally {
      setUploadingMedia(false);
    }
  };

  const downloadMediaToGallery = async (mediaUrl: string, mediaType: 'image' | 'video' = 'image') => {
    try {
      const { status } = await MediaLibrary.requestPermissionsAsync();
      if (status !== 'granted') { Alert.alert('Permission refusée', "Autorise l'accès à la galerie."); return; }
      const cleanUrl = mediaUrl.split('?')[0];
      const rawExt = cleanUrl.split('.').pop()?.toLowerCase();
      const validExt = rawExt && ['jpg', 'jpeg', 'png', 'webp', 'mp4', 'mov'].includes(rawExt)
        ? rawExt : mediaType === 'video' ? 'mp4' : 'jpg';
      const localFileName = `makker_${Date.now()}.${validExt}`;
      const destinationFile = new File(Paths.cache, localFileName);
      const downloadedFile = await File.downloadFileAsync(mediaUrl, destinationFile);
      await MediaLibrary.createAssetAsync(downloadedFile.uri);
      Alert.alert(mediaType === 'video' ? 'Vidéo enregistrée' : 'Photo enregistrée', 'Ajoutée à ta galerie.');
    } catch (error) {
      Alert.alert('Erreur', "Impossible d'enregistrer le média.");
    }
  };

  const showMediaOptions = (mediaUrl: string, mediaType: 'image' | 'video' | null | undefined, msg?: DirectMessage) => {
    const safeMediaType: 'image' | 'video' = mediaType === 'video' ? 'video' : 'image';
    const options: any[] = [
      { text: 'Enregistrer dans la galerie', onPress: () => downloadMediaToGallery(mediaUrl, safeMediaType) },
    ];
    if (msg && msg.sender_id === userId) {
      options.push({ text: 'Supprimer ce message', style: 'destructive', onPress: () => handleDeleteMessage(msg) });
    }
    options.push({ text: 'Annuler', style: 'cancel' });
    Alert.alert('Média', 'Que veux-tu faire ?', options);
  };

  const initiales = `${partner.prenom?.[0] || ''}${partner.nom?.[0] || ''}`.toUpperCase();

  if (showProfile) {
    return <PublicProfileScreen userId={partner.id} onBack={() => setShowProfile(false)} />;
  }

  return (
    <SwipeBack onSwipeBack={onBack}>
      <KeyboardAvoidingView
        style={styles.chatContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={0}
      >
        {/* Header */}
        <View style={styles.chatHeader}>
          <TouchableOpacity style={styles.backBtn} onPress={onBack} hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}>
            <Text style={styles.backArrow}>←</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.headerInfo} onPress={() => setShowProfile(true)} activeOpacity={0.8}>
            {partner.avatar_url ? (
              <Image source={{ uri: partner.avatar_url }} style={styles.headerAvatar} />
            ) : (
              <View style={styles.headerAvatarPlaceholder}>
                <Text style={styles.headerAvatarText}>{initiales}</Text>
              </View>
            )}
            <View>
              <Text style={styles.chatTitle}>{partner.prenom} {partner.nom}</Text>
              <Text style={styles.chatSub}>Voir le profil →</Text>
            </View>
          </TouchableOpacity>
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
              <Text style={styles.emptyChat}>Démarre la conversation avec {partner.prenom} !</Text>
            </View>
          )}

          {messages.map((msg, index) => {
            const previousMsg = messages[index - 1];
            const showTime = shouldShowTime(msg, previousMsg);
            const isMe = msg.sender_id === userId;
            const time = showTime
              ? new Date(msg.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
              : '';

            return (
              <View key={msg.id} style={[styles.msgRow, isMe && styles.msgRowMe]}>
                <View style={styles.msgCol}>
                  {msg.deleted ? (
                    <>
                      <View style={[styles.bubble, styles.bubbleDeleted]}>
                        <Text style={styles.bubbleTextDeleted}>🚫 Message supprimé</Text>
                      </View>
                      {time !== '' && <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>{time}</Text>}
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
                          style={[styles.mediaImage, isMe && { borderColor: PRIMARY }]}
                          resizeMode="cover"
                          fadeDuration={0}
                          onLoad={() => { if (msg.media_url) Image.prefetch(msg.media_url); }}
                        />
                      </TouchableOpacity>
                      {time !== '' && <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>{time}</Text>}
                    </View>
                  ) : msg.media_url && msg.media_type === 'video' ? (
                    <View style={[styles.mediaBubble, isMe && { alignItems: 'flex-end' }]}>
                      <TouchableOpacity activeOpacity={0.9} onLongPress={() => showMediaOptions(msg.media_url!, 'video', msg)}>
                        <View style={[styles.videoBubble, isMe && { backgroundColor: PRIMARY, borderColor: PRIMARY }]}>
                          <Text style={styles.videoIcon}>🎥</Text>
                          <Text style={[styles.videoText, isMe && { color: '#fff' }]}>Vidéo</Text>
                        </View>
                      </TouchableOpacity>
                      {time !== '' && <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>{time}</Text>}
                    </View>
                  ) : (
                    <>
                      <TouchableOpacity activeOpacity={0.85} onLongPress={() => isMe && handleDeleteMessage(msg)}>
                        <View style={[styles.bubble, isMe && { backgroundColor: PRIMARY, borderColor: PRIMARY, borderBottomLeftRadius: 14, borderBottomRightRadius: 4 }]}>
                          <Text style={[styles.bubbleText, isMe && styles.bubbleTextMe]}>{msg.contenu}</Text>
                        </View>
                      </TouchableOpacity>
                      {time !== '' && <Text style={[styles.msgTime, isMe && { textAlign: 'right' }]}>{time}</Text>}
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
            style={[styles.mediaBtn, { backgroundColor: PRIMARY_BG, borderColor: PRIMARY + '40' }, uploadingMedia && { opacity: 0.5 }]}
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

          <TouchableOpacity style={[styles.sendBtn, { backgroundColor: PRIMARY }]} onPress={sendMessage}>
            <Text style={styles.sendText}>↑</Text>
          </TouchableOpacity>
        </View>

        {selectedImage && (
          <Modal visible animationType="none" transparent statusBarTranslucent>
            <TouchableOpacity style={styles.lightboxOverlay} activeOpacity={1} onPress={() => setSelectedImage(null)}>
              <Image source={{ uri: selectedImage }} style={styles.lightboxImage} resizeMode="contain" fadeDuration={0} />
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

const styles = StyleSheet.create({
  chatContainer: { flex: 1, backgroundColor: '#F4F3FF' },
  chatHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingHorizontal: 16, paddingTop: 56, paddingBottom: 14,
    backgroundColor: '#fff', borderBottomWidth: 1, borderBottomColor: '#EEEDFE',
    shadowColor: '#5B52F0', shadowOpacity: 0.05, shadowOffset: { width: 0, height: 2 }, shadowRadius: 6, elevation: 2,
  },
  backBtn: { width: 34, height: 34, borderRadius: 10, backgroundColor: '#EEEDFE', alignItems: 'center', justifyContent: 'center' },
  backArrow: { fontSize: 18, color: '#5B52F0' },
  headerInfo: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  headerAvatar: { width: 38, height: 38, borderRadius: 12 },
  headerAvatarPlaceholder: { width: 38, height: 38, borderRadius: 12, backgroundColor: '#5B52F0', alignItems: 'center', justifyContent: 'center' },
  headerAvatarText: { fontSize: 14, fontWeight: '700', color: '#fff' },
  chatTitle: { fontSize: 14, fontWeight: '700', color: '#1a1a2e' },
  chatSub: { fontSize: 11, fontWeight: '600', marginTop: 1, color: '#5B52F0' },
  messages: { flex: 1 },
  emptyChatWrap: { alignItems: 'center', paddingTop: 40, gap: 8 },
  emptyChatEmoji: { fontSize: 32 },
  emptyChat: { textAlign: 'center', color: '#8888bb', fontSize: 13, fontWeight: '500', paddingHorizontal: 40 },
  msgRow: { flexDirection: 'row', marginBottom: 6 },
  msgRowMe: { flexDirection: 'row-reverse' },
  msgCol: { maxWidth: '75%' },
  bubble: { backgroundColor: '#fff', borderRadius: 14, borderBottomLeftRadius: 4, padding: 10, borderWidth: 1, borderColor: '#DDD8FF' },
  bubbleText: { fontSize: 13, color: '#1a1a2e', lineHeight: 18 },
  bubbleTextMe: { color: '#fff' },
  msgTime: { fontSize: 10, color: '#bbbbdd', marginTop: 3 },
  bubbleDeleted: { backgroundColor: '#F4F3FF', borderColor: '#E8E6FF' },
  bubbleTextDeleted: { fontSize: 12, color: '#bbbbdd', fontStyle: 'italic' },
  mediaBubble: { gap: 3 },
  mediaImage: { width: 210, height: 210, borderRadius: 14, borderWidth: 2, borderColor: '#DDD8FF', backgroundColor: '#EEEDFE' },
  videoBubble: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#fff', borderRadius: 14, borderBottomLeftRadius: 4, padding: 12, borderWidth: 1, borderColor: '#DDD8FF' },
  videoIcon: { fontSize: 20 },
  videoText: { fontSize: 13, fontWeight: '600', color: '#1a1a2e' },
  inputBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    padding: 12, paddingBottom: 16,
    backgroundColor: '#fff', borderTopWidth: 1, borderTopColor: '#EEEDFE',
  },
  mediaBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', borderWidth: 1.5 },
  mediaBtnText: { fontSize: 18 },
  msgInput: { flex: 1, backgroundColor: '#F4F3FF', borderRadius: 22, borderWidth: 1.5, borderColor: '#DDD8FF', paddingHorizontal: 14, paddingVertical: 10, fontSize: 13, color: '#1a1a2e' },
  sendBtn: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  sendText: { fontSize: 18, color: '#fff', fontWeight: '700' },
  lightboxOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.95)', alignItems: 'center', justifyContent: 'center' },
  lightboxImage: { width: Dimensions.get('window').width, height: Dimensions.get('window').height * 0.85 },
  lightboxClose: { position: 'absolute', top: 56, right: 20, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  lightboxCloseText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});