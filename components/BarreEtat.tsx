import React from 'react';
import { StatusBar } from 'expo-status-bar';
import { useIsFocused } from '@react-navigation/native';

/** Heure et batterie de l'iPhone : claires sur fond sombre, sombres sur fond clair. */
export default function BarreEtat({ surFondClair }: { surFondClair: boolean }) {
  return useIsFocused() ? <StatusBar style={surFondClair ? 'dark' : 'light'} /> : null;
}
