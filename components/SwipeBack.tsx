import React, { useRef } from 'react';
import { Animated, Dimensions, Easing, PanResponder, StyleSheet, View } from 'react-native';

const SCREEN_WIDTH = Dimensions.get('window').width;
const SWIPE_THRESHOLD = SCREEN_WIDTH * 0.3;  // 30% de l'écran suffit
const EDGE_WIDTH = SCREEN_WIDTH * 0.25;       // 25% gauche de l'écran (Instagram-like)

type Props = {
  onSwipeBack: () => void;
  children: React.ReactNode;
};

export default function SwipeBack({ onSwipeBack, children }: Props) {
  const translateX = useRef(new Animated.Value(0)).current;
  // Le geste est créé une seule fois : on garde la dernière version de la fonction de retour.
  const retour = useRef(onSwipeBack);
  retour.current = onSwipeBack;
  const isActive = useRef(false);

  const overlayOpacity = translateX.interpolate({
    inputRange: [0, SCREEN_WIDTH],
    outputRange: [0.12, 0],
    extrapolate: 'clamp',
  });

  const shadowOpacity = translateX.interpolate({
    inputRange: [0, SCREEN_WIDTH * 0.1, SCREEN_WIDTH],
    outputRange: [0, 0.12, 0],
    extrapolate: 'clamp',
  });

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onStartShouldSetPanResponderCapture: () => false,

      onMoveShouldSetPanResponder: (evt, gestureState) => {
        const touchX = evt.nativeEvent.pageX;
        const isFromZone = touchX <= EDGE_WIDTH;          // zone large
        const isRightward = gestureState.dx > 10;         // un simple appui ne doit pas déclencher le retour
        const isMoreHorizThanVert = Math.abs(gestureState.dx) > Math.abs(gestureState.dy) * 0.5; // tolérant
        return isFromZone && isRightward && isMoreHorizThanVert;
      },

      onMoveShouldSetPanResponderCapture: () => false,

      onPanResponderGrant: () => {
        isActive.current = true;
        translateX.setValue(0);
      },

      onPanResponderMove: (_, gestureState) => {
        if (!isActive.current) return;
        if (gestureState.dx > 0) {
          translateX.setValue(gestureState.dx);
        }
      },

      onPanResponderRelease: (_, gestureState) => {
        if (!isActive.current) return;
        isActive.current = false;
        const velocity = gestureState.vx;

        if (gestureState.dx > SWIPE_THRESHOLD || velocity > 0.5) {
          // La page finit sa course à la vitesse du doigt, et jamais en plus de 140 ms.
          const reste = SCREEN_WIDTH - Math.max(0, gestureState.dx);
          const vitesse = Math.max(velocity, 1.6); // en points par milliseconde
          Animated.timing(translateX, {
            toValue: SCREEN_WIDTH,
            duration: Math.min(140, Math.max(70, reste / vitesse)),
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }).start(() => {
            // D'abord fermer la page. Si on la remettait en place avant, elle réapparaîtrait le temps d'une image.
            retour.current();
            // Si elle reste affichée malgré tout, on la ramène un peu plus tard.
            setTimeout(() => translateX.setValue(0), 500);
          });
        } else {
          Animated.spring(translateX, {
            toValue: 0,
            useNativeDriver: true,
            bounciness: 0,
            speed: 24,
          }).start();
        }
      },

      onPanResponderTerminate: () => {
        isActive.current = false;
        Animated.spring(translateX, {
          toValue: 0,
          useNativeDriver: true,
          bounciness: 0,
          speed: 20,
        }).start();
      },
    })
  ).current;

  return (
    <View style={styles.root}>
      <Animated.View style={[styles.overlay, { opacity: overlayOpacity }]} pointerEvents="none" />
      <Animated.View
        style={[styles.container, { transform: [{ translateX }] }]}
        {...panResponder.panHandlers}
      >
        <Animated.View style={[styles.leftShadow, { opacity: shadowOpacity }]} pointerEvents="none" />
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  // `isolation` : sans ça, sur iPhone, la page glissante passerait devant les pages ouvertes par-dessus.
  root: { flex: 1, isolation: 'isolate', zIndex: 0 },
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: '#000',
  },
  container: {
    flex: 1,
  },
  leftShadow: {
    position: 'absolute',
    top: 0, bottom: 0, left: -20, width: 20,
    zIndex: 10,
    backgroundColor: 'transparent',
    shadowColor: '#000',
    shadowOffset: { width: -8, height: 0 },
    shadowOpacity: 1,
    shadowRadius: 12,
    elevation: 10,
  },
});