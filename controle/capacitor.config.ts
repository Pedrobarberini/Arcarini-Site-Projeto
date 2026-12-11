import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.arcarini.controller',
  appName: 'arcarini',
  webDir: 'dist',
  backgroundColor: '#e4e1d7',
  // Local consoles can expose ws:// without a TLS certificate. The app loads
  // bundled assets only; never point server.url at a remote development server.
  server: { androidScheme: 'http', cleartext: true },
  ios: { contentInset: 'never' },
  plugins: {
    SystemBars: { style: 'LIGHT', insetsHandling: 'css', initialViewportFitValueHint: 'cover' },
    BluetoothLe: {
      displayStrings: {
        scanning: 'Buscando consoles…',
        cancel: 'Cancelar',
        availableDevices: 'Consoles disponíveis',
        noDeviceFound: 'Nenhum console encontrado',
      },
    },
  },
};

export default config;
