import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Keyboard, Pressable, StyleSheet, View } from 'react-native';
import MapView, { Marker } from 'react-native-maps';
import { changerSport, type Brouillon } from '../../lib/brouillon';
import { chercherLieux, texteLieu, type Lieu } from '../../lib/lieux';
import { LISTE_SPORTS, SPORTS } from '../../lib/sorties';
import { RAYONS, creerStyles, useCouleurs } from '../../theme';
import Champ from '../ui/Champ';
import Icone from '../ui/Icone';
import Texte from '../ui/Texte';

type Props = { b: Brouillon; changer: (b: Brouillon) => void; departs: Lieu[] };

/** Étape 1 : le sport et le point de départ. */
export default function EtapeLieu({ b, changer, departs }: Props) {
  const c = useCouleurs();
  const styles = useStyles();
  const [texte, setTexte] = useState('');
  const [trouves, setTrouves] = useState<Lieu[] | null>(null);
  const [cherche, setCherche] = useState(false);
  const [echec, setEchec] = useState(false);
  // Pendant la recherche, il ne reste que le champ et les lieux trouvés : le clavier prend la moitié de l'écran.
  const [recherche, setRecherche] = useState(false);
  const enCours = useRef<{ minuterie?: ReturnType<typeof setTimeout>; arret?: AbortController }>({});

  const annuler = () => {
    clearTimeout(enCours.current.minuterie);
    enCours.current.arret?.abort();
  };
  useEffect(() => annuler, []);

  const chercher = (t: string) => {
    setTexte(t);
    annuler();
    setEchec(false);
    if (t.trim().length < 3) { setTrouves(null); setCherche(false); return; }
    setCherche(true);
    enCours.current.minuterie = setTimeout(async () => {
      const arret = new AbortController();
      enCours.current.arret = arret;
      const delai = setTimeout(() => arret.abort(), 8000);
      let remplacee = false;
      try {
        setTrouves(await chercherLieux(t, arret.signal));
      } catch (e) {
        // Une recherche remplacée par la suivante n'est pas une erreur.
        remplacee = enCours.current.arret !== arret;
        if (!remplacee) { console.error('Erreur recherche de lieu:', e); setEchec(true); setTrouves(null); }
      } finally {
        clearTimeout(delai);
        if (!remplacee) setCherche(false);
      }
    }, 350);
  };

  const choisir = (lieu: Lieu) => {
    annuler();
    Keyboard.dismiss();
    setTexte(''); setTrouves(null); setCherche(false); setRecherche(false);
    changer({ ...b, lieu });
  };

  const proposes = trouves ?? (texte.length < 3 ? departs : []);

  return (
    <View style={styles.page}>
      {!recherche && <Texte variante="titre" accessibilityRole="header">Qu’est-ce qu’on fait ?</Texte>}
      {!recherche && <View style={styles.sports}>
        {LISTE_SPORTS.map(s => {
          const actif = b.sport === s;
          return (
            <Pressable
              key={s} style={[styles.sport, actif && styles.sportActif]} onPress={() => changer(changerSport(b, s))}
              accessibilityRole="button" accessibilityState={{ selected: actif }} accessibilityLabel={SPORTS[s].nomLong}
            >
              <Icone nom={SPORTS[s].icone} taille={30} poids="gras" couleur={actif ? c.surAccent : c.texte} />
              <Texte variante="detailFort" maxFontSizeMultiplier={1} style={{ color: actif ? c.surAccent : c.texte }}>{SPORTS[s].nom}</Texte>
            </Pressable>
          );
        })}
      </View>}

      {!recherche && <Texte variante="titre" accessibilityRole="header" style={styles.suite}>On part d’où ?</Texte>}

      {b.lieu ? (
        <View style={styles.choisi}>
          <MapView
            key={`${b.lieu.nom}${b.lieu.detail}`}
            style={styles.carte}
            userInterfaceStyle={c.sombre ? 'dark' : 'light'}
            initialRegion={{ latitude: b.lieu.latitude, longitude: b.lieu.longitude, latitudeDelta: 0.008, longitudeDelta: 0.008 }}
            rotateEnabled={false} pitchEnabled={false}
            onPress={e => changer({ ...b, lieu: { ...b.lieu!, ...e.nativeEvent.coordinate } })}
          >
            <Marker coordinate={{ latitude: b.lieu.latitude, longitude: b.lieu.longitude }} pinColor={c.accent} />
          </MapView>
          <View style={styles.rang}>
            <Icone nom="map-pin" taille={22} poids="plein" />
            <View style={{ flex: 1 }}>
              <Texte variante="nom" numberOfLines={2}>{texteLieu(b.lieu)}</Texte>
              <Texte variante="petit" couleur="texteDoux">Touche la carte pour ajuster le point</Texte>
            </View>
            <Pressable style={styles.changer} onPress={() => changer({ ...b, lieu: null })} accessibilityRole="button" accessibilityLabel="Changer de lieu">
              <Icone nom="x" taille={20} poids="gras" couleur={c.texteDoux} />
            </Pressable>
          </View>
        </View>
      ) : (
        <>
          <Champ
            icone="magnifying-glass" placeholder="Une gare, un parc, une adresse" value={texte} onChangeText={chercher}
            onEffacer={() => chercher('')} autoCorrect={false} returnKeyType="search"
            onFocus={() => setRecherche(true)} onBlur={() => { if (!texte.trim()) setRecherche(false); }}
          />
          {cherche && <ActivityIndicator color={c.texteDoux} style={{ marginTop: 8 }} />}
          {echec && <Texte variante="detail" couleur="texteDoux">La recherche ne répond pas. Vérifie ta connexion et réessaie.</Texte>}
          {!cherche && trouves?.length === 0 && <Texte variante="detail" couleur="texteDoux">Aucun lieu trouvé. Essaie un nom plus court.</Texte>}
          {!cherche && proposes.length > 0 && (
            <View>
              {!trouves && <Texte variante="detailFort" couleur="texteDoux" style={styles.sousTitre}>Tes derniers départs</Texte>}
              {proposes.map(l => (
                <Pressable
                  key={`${l.nom}${l.detail}${l.latitude}`} onPress={() => choisir(l)}
                  style={({ pressed }) => [styles.lieu, pressed && { opacity: 0.6 }]} accessibilityRole="button"
                >
                  <Icone nom={trouves ? 'map-pin' : 'clock'} taille={21} couleur={c.texteDoux} />
                  <View style={{ flex: 1 }}>
                    <Texte variante="nom" numberOfLines={1}>{l.nom}</Texte>
                    {!!l.detail && <Texte variante="petit" couleur="texteDoux" numberOfLines={1}>{l.detail}</Texte>}
                  </View>
                </Pressable>
              ))}
            </View>
          )}
        </>
      )}
    </View>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  page: { gap: 14 },
  suite: { marginTop: 16 },
  sports: { flexDirection: 'row', gap: 8 },
  sport: { flex: 1, height: 92, borderRadius: RAYONS.bouton, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center', gap: 8 },
  sportActif: { backgroundColor: c.accent },
  choisi: { borderRadius: RAYONS.carte, overflow: 'hidden', backgroundColor: c.surface },
  carte: { height: 170, width: '100%' },
  rang: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingLeft: 16, paddingVertical: 10 },
  changer: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center' },
  sousTitre: { marginTop: 6, marginBottom: 2 },
  lieu: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 60, borderBottomWidth: 1, borderBottomColor: c.filet },
}));
