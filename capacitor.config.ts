import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.moresmoother.jiv',
  appName: 'Jiv',
  webDir: '.output/public',
  server: {
    cleartext: false,
    androidScheme: 'https',
    url: 'https://www.jiv.lol',
  },
};

export default config;
