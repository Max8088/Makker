import React, { useEffect, useRef, useState } from 'react';
import { Alert, Keyboard, Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { brouillonDepuis, ceQuiManque, depart, ligneEnBase, nouveauBrouillon, texteHeure, type Brouillon } from '../../lib/brouillon';
import { derniersDeparts, texteLieu, type Lieu } from '../../lib/lieux';
import { photoDeSortie } from '../../lib/photos';
import { lireSports, type SportPratique } from '../../lib/profils';
import { chargerRdv } from '../../lib/rdv';
import { creerSerie, nomRythme } from '../../lib/series';
import { SPORTS, avecDelai, titreJour, type Sortie } from '../../lib/sorties';
import { supabase } from '../../lib/supabase';
import { MARGE, RAYONS, TOUCHE, creerStyles } from '../../theme';
import PhotoCadree from '../PhotoCadree';
import Bouton from '../ui/Bouton';
import FormulaireDefilant from '../ui/FormulaireDefilant';
import Icone from '../ui/Icone';
import Texte from '../ui/Texte';
import EtapeDetails from './EtapeDetails';
import EtapeLieu from './EtapeLieu';
import EtapeQuand from './EtapeQuand';

const ETAPES = ['Sport et lieu', 'Date et heure', 'Niveau et places'];

type Props = {
  /** Sortie à modifier. Absente : on en crée une. */
  sortie?: Sortie;
  onFermer: () => void;
  onEnregistree: (s: Sortie) => void;
};

/** Créer ou modifier une sortie, en trois étapes. */
export default function AssistantSortie({ sortie, onFermer, onEnregistree }: Props) {
  const styles = useStyles();
  const { top: haut, bottom: bas } = useSafeAreaInsets();
  const { width: largeur } = useWindowDimensions();
  const [b, setB] = useState<Brouillon>(() => (sortie ? brouillonDepuis(sortie) : nouveauBrouillon()));
  const [etape, setEtape] = useState(0);
  const [envoi, setEnvoi] = useState(false);
  const [departs, setDeparts] = useState<Lieu[]>([]);
  const [mesSports, setMesSports] = useState<SportPratique[]>([]);
  const touche = useRef(false);

  useEffect(() => {
    let monte = true;
    (async () => {
      try {
        const { data: { session } } = await avecDelai(supabase.auth.getSession());
        const moi = session?.user?.id;
        if (!moi) return;
        const [lieux, profil] = await avecDelai(Promise.all([
          derniersDeparts(moi),
          supabase.from('profiles').select('sport_principal, niveau, sports').eq('id', moi).single(),
        ]));
        if (!monte) return;
        setDeparts(lieux);
        // On démarre sur le sport et le niveau de la personne, sauf si elle a déjà commencé à remplir.
        const miens = profil.data ? lireSports(profil.data) : [];
        setMesSports(miens);
        if (!sortie && !touche.current && miens[0]) setB(nouveauBrouillon(miens[0].sport, miens[0].niveau));
        // En modification, la sortie ne porte que la commune : on reprend le point de départ exact.
        if (sortie) {
          const point = await avecDelai(chargerRdv(sortie.id));
          if (monte && point?.latitude && point.longitude && !touche.current) {
            const [nom, ...reste] = point.lieu.split(', ');
            setB(x => ({ ...x, lieu: { nom, detail: reste.join(', '), latitude: point.latitude!, longitude: point.longitude! } }));
          }
        }
      } catch (e) {
        console.error('Erreur préparation de la sortie:', e);
      }
    })();
    return () => { monte = false; };
  }, [sortie]);

  const changer = (x: Brouillon) => {
    touche.current = true;
    // En changeant de sport, on propose le niveau de la personne dans ce sport.
    const mien = x.sport !== b.sport ? mesSports.find(s => s.sport === x.sport) : undefined;
    setB(mien ? { ...x, niveau: mien.niveau } : x);
  };
  const aller = (n: number) => { Keyboard.dismiss(); setEtape(n); };

  const enregistrer = async () => {
    const incomplete = [0, 1, 2].find(n => ceQuiManque(b, n));
    if (incomplete !== undefined) {
      aller(incomplete);
      Alert.alert('Il manque quelque chose', ceQuiManque(b, incomplete)!);
      return;
    }
    setEnvoi(true);
    try {
      const { data: { session } } = await avecDelai(supabase.auth.getSession());
      const moi = session?.user?.id;
      if (!moi) throw new Error('Session absente');
      const ligne = ligneEnBase(b);
      const { data, error } = await avecDelai(Promise.resolve(sortie
        ? supabase.from('sorties').update(ligne).eq('id', sortie.id).select().single()
        : supabase.from('sorties').insert({ ...ligne, createur_id: moi, created_at: new Date().toISOString() }).select().single()), 15000);
      if (error) throw error;
      if (!sortie && b.rythme) {
        // La première date est publiée : le serveur crée les suivantes.
        try {
          await avecDelai(creerSerie((data as Sortie).id, b.rythme), 15000);
        } catch (e) {
          console.error('Erreur création de la série:', e);
          Alert.alert('Sortie publiée', 'Mais les dates suivantes n’ont pas pu être créées. Vérifie ta connexion.');
        }
      }
      onEnregistree(data as Sortie);
    } catch (e) {
      console.error('Erreur enregistrement de la sortie:', e);
      Alert.alert(sortie ? 'Modification impossible' : 'Publication impossible', 'Vérifie ta connexion et réessaie.');
    } finally {
      setEnvoi(false);
    }
  };

  const manque = ceQuiManque(b, etape);
  const derniere = etape === 2;
  const d = depart(b);

  const entete = (
    <>
      <View style={[styles.entete, { paddingTop: haut + 4 }]}>
        <Pressable style={styles.fermer} onPress={etape > 0 && !sortie ? () => aller(etape - 1) : onFermer} accessibilityRole="button" accessibilityLabel={etape > 0 && !sortie ? 'Étape précédente' : 'Fermer'}>
          <Icone nom={etape > 0 && !sortie ? 'arrow-left' : 'x'} taille={22} poids="gras" />
        </Pressable>
        <Texte variante="corpsFort" numberOfLines={1}>{sortie ? 'Modifier ma sortie' : 'Nouvelle sortie'}</Texte>
        <Texte variante="detail" couleur="texteDoux" style={styles.compte}>{etape + 1} sur 3</Texte>
      </View>

      <View style={styles.avancee}>
        {ETAPES.map((nom, n) => {
          const atteignable = !!sortie || n < etape;
          return (
            <Pressable key={nom} style={styles.segmentZone} disabled={!atteignable} onPress={() => aller(n)} accessibilityRole="button" accessibilityLabel={`Étape ${n + 1} : ${nom}`} accessibilityState={{ selected: n === etape }}>
              <View style={[styles.segment, n < etape && styles.segmentFait, n === etape && styles.segmentActif]} />
            </Pressable>
          );
        })}
      </View>
    </>
  );

  const pied = (
    <View style={[styles.pied, { paddingBottom: Math.max(bas, 16) }]}>
      {manque && <Texte variante="detail" couleur="texteDoux" style={styles.manque}>{manque}</Texte>}
      {sortie ? (
        <View style={styles.rang}>
          <Bouton titre="Enregistrer" style={{ flex: 1 }} desactive={!!manque} enCours={envoi} onPress={enregistrer} />
          {!derniere && <Bouton titre="Suite" genre="discret" desactive={!!manque} onPress={() => aller(etape + 1)} />}
        </View>
      ) : (
        <Bouton titre={derniere ? 'Publier ma sortie' : 'Continuer'} desactive={!!manque} enCours={envoi} onPress={derniere ? enregistrer : () => aller(etape + 1)} />
      )}
    </View>
  );

  return (
    <FormulaireDefilant entete={entete} pied={pied} page={etape}>
      {etape > 0 && b.lieu && (
        <Pressable style={styles.resume} onPress={() => aller(0)} accessibilityRole="button" accessibilityLabel={`${SPORTS[b.sport].nomLong}, ${texteLieu(b.lieu)}. Modifier`}>
          {etape === 1 && (
            <PhotoCadree photo={photoDeSortie({ id: sortie?.id ?? '', sport: b.sport, titre: '', lieu: texteLieu(b.lieu), lieu_rencontre: '' })} sport={b.sport} largeur={largeur - MARGE * 2} hauteur={128} />
          )}
          <View style={styles.resumeTexte}>
            <Icone nom={SPORTS[b.sport].icone} taille={26} poids="gras" />
            <View style={{ flex: 1 }}>
              <Texte variante="nom" numberOfLines={1}>{texteLieu(b.lieu)}</Texte>
              <Texte variante="petit" couleur="texteDoux">{SPORTS[b.sport].nomLong}{etape === 2 && d ? `, ${titreJour(d).toLowerCase()} à ${texteHeure(b.minutes)}${nomRythme(b.rythme) ? `, ${nomRythme(b.rythme)!.toLowerCase()}` : ''}` : ''}</Texte>
            </View>
            <Icone nom="pencil-simple" taille={21} />
          </View>
        </Pressable>
      )}
      {etape === 0 && <EtapeLieu b={b} changer={changer} departs={departs} />}
      {etape === 1 && <EtapeQuand b={b} changer={changer} nouvelle={!sortie} />}
      {etape === 2 && <EtapeDetails b={b} changer={changer} />}
    </FormulaireDefilant>
  );
}

const useStyles = creerStyles(c => StyleSheet.create({
  entete: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: MARGE },
  fermer: { width: TOUCHE, height: TOUCHE, borderRadius: TOUCHE / 2, backgroundColor: c.surface, alignItems: 'center', justifyContent: 'center' },
  compte: { width: 64, textAlign: 'right' },
  avancee: { flexDirection: 'row', gap: 7, paddingHorizontal: MARGE, paddingTop: 6 },
  segmentZone: { flex: 1, height: 28, justifyContent: 'center' },
  segment: { height: 5, borderRadius: 3, backgroundColor: c.filet },
  segmentFait: { backgroundColor: c.texte },
  segmentActif: { backgroundColor: c.accent },
  resume: { borderRadius: RAYONS.carte, overflow: 'hidden', backgroundColor: c.surface },
  resumeTexte: { flexDirection: 'row', alignItems: 'center', gap: 13, paddingHorizontal: 16, paddingVertical: 13 },
  pied: { paddingHorizontal: MARGE, paddingTop: 12, borderTopWidth: 1, borderTopColor: c.filet, backgroundColor: c.fond, gap: 10 },
  manque: { textAlign: 'center' },
  rang: { flexDirection: 'row', gap: 10 },
}));
