import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.naveen.quicklist',
  appName: 'Quick List',
  webDir: 'www',
  android: { allowMixedContent: false },
  plugins: {
    SystemBars: { insetsHandling: 'css' },
    CapacitorSQLite: { androidIsEncryption: false },
    LocalNotifications: { smallIcon: 'ic_stat_quicklist', iconColor: '#3F7FD9' },
  },
};

export default config;
