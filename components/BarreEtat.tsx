import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';

/** Heure et batterie de l'iPhone : claires sur fond sombre, sombres sur fond clair. Sur une photo, voir `FonduHaut`. */
export default function BarreEtat({ surFondClair }: { surFondClair: boolean }) {
  return useIsFocused() ? <StatusBar style={surFondClair ? 'dark' : 'light'} /> : null;
}
