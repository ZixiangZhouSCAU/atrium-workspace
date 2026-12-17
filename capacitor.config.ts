import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'com.atrium.workspace',
  appName: 'Atrium',
  webDir: 'dist',
  server: {
    // Use http scheme + cleartext so IP-based cloud servers work before an HTTPS domain is bound.
    // Once you bind an HTTPS domain, both HTTPS and HTTP work seamlessly.
    androidScheme: 'http',
    cleartext: true,
  },
  android: {
    allowMixedContent: true,
  },
}

export default config
