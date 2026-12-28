import type { CapacitorConfig } from '@capacitor/cli'

const config: CapacitorConfig = {
  appId: 'org.omega.platform.hostui',
  appName: 'Omega HostUI',
  webDir: 'dist',
  server: { cleartext: false },
  android: { allowMixedContent: false },
}
export default config
