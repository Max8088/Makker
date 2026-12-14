import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatars';
import BarreEtat from '../components/BarreEtat';
import { usePlaceBarre } from '../components/BarreOnglets';
import PhotoCadree from '../components/PhotoCadree';
import Bouton from '../components/ui/Bouton';
import Champ from '../components/ui/Champ';
import Icone from '../components/ui/Icone';
import Texte from '../components/ui/Texte';
import { chargerGroupes, chargerPrives, estPassee, quand, type ConversationPrivee, type Groupe } from '../lib/messagerie';
import { photoDeSortie } from '../lib/photos';
import { avecDelai, heureCourte, titreJour, titreSortie, type Personne, type Sortie } from '../lib/sorties';
import { supabase } from '../lib/supabase';
import { MARGE, POLICES, RAYONS, TOUCHE, creerStyles, useCouleurs } from '../theme';
import DirectChatScreen from './DirectChatScreen';
import GroupChatScreen from './GroupChatScreen';

type Props = { onConversationsUpdated?: () => void };

/** Nombre de sorties passées montrées avant « Voir les … sorties passées ». */
const PASSEES_VISIBLES = 4;

/** Pour chercher sans se soucier des accents ni des majuscules. */
const simple = (t?: string | null) => (t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

export default function MessagesScreen({ onConversationsUpdated }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const navigation = useNavigation<any>();
  /** Conversation demandée par une notification : une sortie, ou une personne en privé. */
  const demande: { groupe?: string; prive?: string } | undefined = useRoute<any>().params;
  const haut = useSafeAreaInsets().top;
  const placeBarre = usePlaceBarre();

  const [onglet, setOnglet] = useState<'groupes' | 'prives'>('groupes');
  const [groupes, setGroupes] = useState<Groupe[]>([]);
  const [prives, setPrives] = useState<ConversationPrivee[]>([]);
  const [statut, setStatut] = useState<'chargement' | 'pret' | 'erreur'>('chargement');
  const [rafraichit, setRafraichit] = useState(false);
  const [recherche, setRecherche] = useState<string | null>(null);
  const [toutesPassees, setToutesPassees] = useState(false);
  const [groupeOuvert, setGroupeOuvert] = useState<Sortie | null>(null);
  const [priveOuvert, setPriveOuvert] = useState<Personne | null>(null);

  const monte = useRef(true);
  useEffect(() => {
    monte.current = true;
    return () => { monte.current = false; };
  }, []);

  const charger = useCallback(async () => {
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      if (!session) throw new Error('Connexion indisponible');
      const [g, p] = await avecDelai(Promise.all([chargerGroupes(session.user.id), chargerPrives(session.user.id)]));
      if (!monte.current) return;
      setGroupes(g);
      setPrives(p);
      setStatut('pret');
    } catch (e) {
      console.error('Erreur chargement des conversations:', e);
      if (monte.current) setStatut(s => (s === 'pret' ? s : 'erreur'));
    } finally {
      if (monte.current) setRafraichit(false);
    }
  }, []);

  useFocusEffect(useCallback(() => { charger(); }, [charger]));

  useEffect(() => {
    const { groupe, prive } = demande ?? {};
    if (!groupe && !prive) return;
    navigation.setParams({ groupe: undefined, prive: undefined });
    const ouvrir = async () => {
      try {
        const table = groupe ? supabase.from('sorties').select('*').eq('id', groupe) : supabase.from('profiles').select('id, prenom, avatar_url').eq('id', prive!);
        const { data, error } = await avecDelai(Promise.resolve(table.single()));
        if (error) throw error;
        if (!monte.current) return;
        setGroupeOuvert(groupe ? (data as Sortie) : null);
        setPriveOuvert(groupe ? null : (data as Personne));
      } catch (e) {
        // La sortie a pu être supprimée entre-temps : on reste sur la liste.
        console.error('Erreur ouverture depuis une notification:', e);
      }
    };
    ouvrir();
  }, [demande, navigation]);

  const fermer = () => {
    setGroupeOuvert(null);
    setPriveOuvert(null);
    charger();
    onConversationsUpdated?.();
  };

  const mot = simple((recherche ?? '').trim());
  const { aVenir, passees } = useMemo(() => {
    const trouves = groupes.filter(g => !mot || simple(g.titre).includes(mot) || g.inscrits.some(p => simple(p.prenom).includes(mot)));
    return {
      aVenir: trouves.filter(g => !estPassee(g)),
      passees: trouves.filter(estPassee).sort((a, b) => b.debut.getTime() - a.debut.getTime()),
    };
  }, [groupes, mot]);
  const privesTrouves = prives.filter(x => simple(x.personne.prenom).includes(mot));
  const passeesMontrees = toutesPassees || mot ? passees : passees.slice(0, PASSEES_VISIBLES);

  const segment = (cle: typeof onglet, titre: string, nonLus: boolean) => {
    const actif = onglet === cle;
    const point = nonLus && !actif;
    return (
      <Pressable
        style={[styles.segment, actif && styles.segmentActif]} onPress={() => setOnglet(cle)}
        accessibilityRole="button" accessibilityState={{ selected: actif }} accessibilityLabel={point ? `${titre}, messages non lus` : titre}
      >
        <Texte variante="detailFort" style={{ color: actif ? c.surSelection : c.texte, fontSize: 15 }}>{titre}</Texte>
        {point && <View style={styles.point} />}
      </Pressable>
    );
  };

  const ligne = (x: {
    cle: string; vignette: React.ReactNode; titre: string; sousTitre?: string; dernier: { quand: string; texte: string } | null;
    nonLus: number; ouvrir: () => void; discrete?: boolean;
  }) => (
    <Pressable
      key={x.cle} onPress={x.ouvrir} style={({ pressed }) => [styles.ligne, x.discrete && { opacity: 0.75 }, pressed && { opacity: 0.6 }]}
      accessibilityRole="button" accessibilityLabel={[x.titre, x.sousTitre, x.nonLus > 0 && `${x.nonLus} non lus`, x.dernier?.texte].filter(Boolean).join('. ')}
    >
      {x.vignette}
      <View style={styles.infos}>
        <View style={styles.rang}>
          <Texte variante="nom" numberOfLines={2} style={styles.souple}>{x.titre}</Texte>
          {x.dernier && <Texte variante="petit" couleur={x.nonLus > 0 ? 'texte' : 'texteDoux'}>{quand(x.dernier.quand)}</Texte>}
        </View>
        {x.sousTitre && <Texte variante="petit" couleur="texteDoux" numberOfLines={1}>{x.sousTitre}</Texte>}
        <View style={styles.rang}>
          <Texte variante={x.nonLus > 0 ? 'detailFort' : 'detail'} couleur={x.nonLus > 0 ? 'texte' : 'texteDoux'} numberOfLines={1} style={styles.souple}>
            {x.dernier?.texte ?? 'Lance la discussion'}
          </Texte>
          {x.nonLus > 0 && (
            <View style={styles.badge}>
              <Texte variante="petit" maxFontSizeMultiplier={1} style={styles.badgeTexte}>{x.nonLus > 9 ? '9+' : x.nonLus}</Texte>
            </View>
          )}
        </View>
      </View>
    </Pressable>
  );

  const ligneGroupe = (g: Groupe, discrete = false) => ligne({
    cle: g.id,
    vignette: <View style={styles.vignette}><PhotoCadree mini photo={photoDeSortie(g)} sport={g.sport} largeur={66} hauteur={66} /></View>,
    titre: titreSortie(g),
    sousTitre: discrete ? titreJour(g.debut) : `${titreJour(g.debut)}, ${heureCourte(g.debut)}`,
    dernier: g.dernier, nonLus: g.nonLus, ouvrir: () => setGroupeOuvert(g), discrete,
  });

  const vide = (titre: string, texte: string, bouton?: React.ReactNode) => (
    <View style={styles.vide}>
      <Texte variante="titre">{titre}</Texte>
      <Texte couleur="texteDoux">{texte}</Texte>
      {bouton}
    </View>
  );

  const contenu = () => {
    if (statut === 'chargement') {
      return [0, 1, 2, 3].map(i => (
        <View key={i} style={styles.ligne}>
          <View style={[styles.vignette, styles.bloc]} />
          <View style={styles.infos}>
            <View style={[styles.bloc, styles.trait]} />
            <View style={[styles.bloc, styles.traitCourt]} />
          </View>
        </View>
      ));
    }
    if (statut === 'erreur') {
      return vide('Impossible de charger tes messages', 'Vérifie ta connexion, puis réessaie.',
        <Bouton titre="Réessayer" icone="arrow-clockwise" onPress={() => { setStatut('chargement'); charger(); }} />);
    }
    if (onglet === 'prives') {
      if (prives.length === 0) return vide('Pas encore de message privé', 'Pour écrire à quelqu’un, ouvre son profil depuis une sortie.');
      if (privesTrouves.length === 0) return vide('Aucun résultat', 'Essaie un autre prénom.');
      return privesTrouves.map(x => ligne({
        cle: x.personne.id, vignette: <Avatar personne={x.personne} taille={58} />, titre: x.personne.prenom,
        dernier: x.dernier, nonLus: x.nonLus, ouvrir: () => setPriveOuvert(x.personne),
      }));
    }
    if (groupes.length === 0) {
      return vide('Aucune conversation', 'Chaque sortie a son groupe. Rejoins-en une pour discuter.',
        <Bouton titre="Voir les sorties" onPress={() => navigation.navigate('Feed')} />);
    }
    if (aVenir.length + passees.length === 0) return vide('Aucun résultat', 'Essaie un autre mot.');
    return (
      <>
        {aVenir.length > 0 && <Texte variante="detailFort" couleur="texteDoux" style={styles.section} accessibilityRole="header">À venir</Texte>}
        {aVenir.map(g => ligneGroupe(g))}
        {passees.length > 0 && <Texte variante="detailFort" couleur="texteDoux" style={styles.section} accessibilityRole="header">Passées</Texte>}
        {passeesMontrees.map(g => ligneGroupe(g, true))}
        {passees.length > passeesMontrees.length && (
          <View style={styles.plus}>
            <Bouton compact genre="discret" titre={`Voir les ${passees.length} sorties passées`} onPress={() => setToutesPassees(true)} />
          </View>
        )}
      </>
    );
  };

  return (
    <View style={styles.page}>
      {!groupeOuvert && !priveOuvert && <BarreEtat surFondClair={!c.sombre} />}
      <View style={[styles.entete, { paddingTop: haut + 4 }]}>
        <View style={styles.rang}>
          <Texte variante="ecran" accessibilityRole="header">Messages</Texte>
          <Pressable
            style={styles.rond} onPress={() => setRecherche(r => (r === null ? '' : null))}
            accessibilityRole="button" accessibilityLabel={recherche === null ? 'Rechercher' : 'Fermer la recherche'}
          >
            <Icone nom={recherche === null ? 'magnifying-glass' : 'x'} taille={23} />
          </Pressable>
        </View>
        {recherche !== null && (
          <Champ
            icone="magnifying-glass" placeholder={onglet === 'groupes' ? 'Une sortie, un prénom' : 'Un prénom'}
            value={recherche} onChangeText={setRecherche} autoFocus autoCorrect={false}
          />
        )}
        <View style={styles.segments}>
          {segment('groupes', 'Groupes', groupes.some(g => g.nonLus > 0))}
          {segment('prives', 'Privé', prives.some(x => x.nonLus > 0))}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: placeBarre }} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        refreshControl={<RefreshControl refreshing={rafraichit} tintColor={c.accent} onRefresh={() => { setRafraichit(true); charger(); }} />}
      >
        {contenu()}
      </ScrollView>

      {groupeOuvert && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <GroupChatScreen key={groupeOuvert.id} sortie={groupeOuvert} onBack={fermer} />
        </View>
      )}
      {priveOuvert && (
        <View style={StyleSheet.absoluteFill} accessibilityViewIsModal>
          <DirectChatScreen key={priveOuvert.id} partner={priveOuvert} onBack={fermer} />
        </View>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { flex: 1, backgroundColor: c.fond },
  entete: { paddingHorizontal: MARGE, paddingBottom: 6, gap: 14 },
  rang: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  souple: { flexShrink: 1 },
  rond: { width: TOUCHE, height: TOUCHE, borderRadius: TOUCHE / 2, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  segments: { flexDirection: 'row', height: 50, borderRadius: 25, backgroundColor: c.surface, padding: 4 },
  segment: { flex: 1, borderRadius: 21, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  segmentActif: { backgroundColor: c.selection },
  point: { width: 10, height: 10, borderRadius: 5, backgroundColor: c.accent, borderWidth: 1.5, borderColor: c.surAccentDoux },
  section: { paddingHorizontal: MARGE, paddingTop: 18, paddingBottom: 4 },
  ligne: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: MARGE, paddingVertical: 10 },
  vignette: { width: 66, height: 66, borderRadius: 18, overflow: 'hidden' },
  infos: { flex: 1, gap: 3 },
  badge: { minWidth: 23, height: 23, borderRadius: 12, paddingHorizontal: 6, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' },
  badgeTexte: { color: c.surAccent, fontFamily: POLICES.texteFort },
  vide: { paddingHorizontal: MARGE, paddingTop: 44, gap: 12 },
  plus: { paddingHorizontal: MARGE, paddingTop: 10, alignItems: 'flex-start' },
  bloc: { backgroundColor: c.surface },
  trait: { height: 16, width: '65%', borderRadius: RAYONS.rond },
  traitCourt: { height: 14, width: '45%', borderRadius: RAYONS.rond, marginTop: 8 },
}));
