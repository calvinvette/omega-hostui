import type { StackClient } from '../registry/client.ts'

/** Resolve once per user action through the workspace proxy, including the exact attempt. */
export async function taskUrl(client: StackClient, eventId: string, caller?: AbortSignal) {
  const result = await client.resolveTask(eventId, caller)
  if (!result || typeof result !== 'object' || !('url' in result) || typeof result.url !== 'string') return
  const url = new URL(result.url)
  const local = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (url.username || url.password || (url.protocol !== 'https:' && !(local && url.protocol === 'http:'))) return
  return url.href
}
