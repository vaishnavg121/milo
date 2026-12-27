import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'app.milo.phone',
  appName: 'Milo',
  webDir: 'dist',
  // The computer is reached at an address on the own network, which has no certificate. Milo's own encryption, with the key
  // from the QR code, protects everything that passes there; https pages may not open such connections.
  server: { androidScheme: 'http', cleartext: true },
  android: { allowMixedContent: false },
  // Milo's page reaches to the edges of the screen and keeps clear of the bars itself (phone.css).
  plugins: { SystemBars: { insetsHandling: 'css', initialViewportFitValueHint: 'cover', style: 'DARK' } },
};
export default config;
