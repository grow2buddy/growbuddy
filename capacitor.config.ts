import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.growbuddy.app',
  appName: '宝贝快长大',
  webDir: 'dist-mobile',
  server: {
    androidScheme: 'http',
    cleartext: true
  },
  android: {
    backgroundColor: '#fff7ec'
  }
}

export default config
