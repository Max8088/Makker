// Complète app.json au moment du build.
//
// La clé Google Maps n'est pas dans le dépôt, qui est public : EAS la fournit pendant la fabrication
// (variable secrète GOOGLE_MAPS_IOS_KEY, rangée sur expo.dev). Sans elle, l'app garde le plan d'Apple.
module.exports = ({ config }) => {
  const cle = process.env.GOOGLE_MAPS_IOS_KEY;
  if (!cle) return config;
  return {
    ...config,
    plugins: [...(config.plugins ?? []), ['react-native-maps', { iosGoogleMapsApiKey: cle }]],
    // Dit à l'app que cette version contient Google Maps (voir components/Carte.tsx).
    extra: { ...config.extra, carteGoogle: true },
  };
};
