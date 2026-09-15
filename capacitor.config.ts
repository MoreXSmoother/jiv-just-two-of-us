import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.moresmoother.jiv',
  appName: 'Jiv',
  webDir: 'dist',
  server: {
    cleartext: false,
    androidScheme: 'https',
  },
};

export default config;
