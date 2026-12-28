import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'HOSTUI_')
  const allowedHosts = (env.HOSTUI_ALLOWED_HOSTS ?? '').split(',').map(name => name.trim()).filter(Boolean)
  // The standalone demo never forwards credentials unless a local gateway is selected.
  const target = env.HOSTUI_GATEWAY
  if (target && !/^http:\/\/127\.0\.0\.1:\d{1,5}$/.test(target)) {
    throw new Error('HOSTUI_GATEWAY must be an http://127.0.0.1:port origin')
  }
  const proxy = target ? {
    '^/v1/workspaces/': { target },
    '^/api/solutions/omega-stack/pipeline\\.readiness$': { target },
  } : undefined
  return {
    define: { 'import.meta.env.HOSTUI_DEV_GATEWAY': JSON.stringify(Boolean(target)) },
    server: { allowedHosts, proxy },
    preview: { allowedHosts, proxy },
  }
})
