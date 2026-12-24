import { expect, test } from '@playwright/test'
import { createServer } from 'vite'

// Stand in for the three libraries loaded by the real Maps loader. Never send
// observations, an API key or even an SDK request to the external service.
const sdk = `
  const markers = [], areas = [], paths = []
  class MapView {
    constructor(host, options) { host.dataset.mapId = options.mapId }
    fitBounds() {}
  }
  class Overlay {
    constructor(options) { Object.assign(this, options) }
    setMap(map) { this.map = map }
  }
  class AdvancedMarkerElement extends Overlay {
    constructor(options) { super(options); markers.push(this) }
    append(pin) { this.pin = pin }
    addListener(type, click) { this.click = click; return { remove: () => delete this.click } }
  }
  class PinElement extends Overlay {}
  class Circle extends Overlay { constructor(options) { super(options); areas.push(this) } }
  class Polyline extends Overlay {
    constructor(options) { super(options); paths.push(this) }
    setPath(points) { this.points = points }
  }
  class LatLngBounds { extend() {} }
  window.mapTrial = { markers, areas, paths }
  window.google.maps.importLibrary = async name => ({
    maps: { Map: MapView, Circle, Polyline }, marker: { AdvancedMarkerElement, PinElement }, core: { LatLngBounds }
  })[name]
  window.google.maps.__ib__()
`

interface Trial {
  markers: { title: string; click?: () => void; map?: object; position: { lat: number; lng: number } }[]
  areas: { map?: object; radius: number }[]
  paths: { map?: object; points: { lat: number; lng: number }[] }[]
}

declare global { interface Window { mapTrial: Trial } }

test('Maps requires opt-in, follows playback and releases its markers even when the SDK is unavailable', async ({ page }) => {
  // Use a separate loopback server so the normal bundle always keeps its own build settings.
  const server = await createServer({ configFile: false, envFile: false, logLevel: 'error',
    cacheDir: 'node_modules/.vite/maps-test', server: { host: '127.0.0.1', port: 0, hmr: false },
    define: { 'import.meta.env.VITE_GOOGLE_MAPS_KEY': '"test-key"', 'import.meta.env.VITE_GOOGLE_MAPS_ID': '"test-map"' },
  })
  try {
    await server.listen()
    const requests: string[] = []
    let blocked = false
    const origin = new URL(server.resolvedUrls!.local[0]).origin
    await page.context().route(/.*/, async route => {
      const url = new URL(route.request().url())
      if (url.origin === origin) return route.continue()
      requests.push(url.origin + url.pathname)
      if (blocked || url.hostname !== 'maps.googleapis.com' || url.pathname !== '/maps/api/js') return route.abort()
      expect(url.searchParams.get('key')).toBe('test-key')
      await route.fulfill({ contentType: 'application/javascript', body: sdk })
    })
    const launch = async () => {
      await page.goto(origin)
      await page.locator('nav').getByText('Map', { exact: true }).click()
      await expect(page.locator('.pin')).toHaveCount(4)
      expect(requests).toHaveLength(blocked ? 1 : 0)
      await page.getByRole('button', { name: 'Google Maps' }).click()
    }
    await launch()
    await expect.poll(() => requests).toEqual(['https://maps.googleapis.com/maps/api/js'])
    await expect(page.locator('[data-map-id="test-map"]')).toBeVisible()
    await expect.poll(() => page.evaluate(() => window.mapTrial.areas.map(a => a.radius))).toEqual([125])
    await page.evaluate(() => window.mapTrial.markers.find(pin => pin.title === 'File transfer · Estimated')!.click!())
    await expect(page.getByText(/Last location · File transfer/)).toBeVisible()
    await page.getByLabel('Seek to timestamp').click()
    await page.getByLabel('Timestamp (UTC)').fill('2026-12-15T10:30')
    await page.getByRole('button', { name: 'Seek', exact: true }).click()
    await expect.poll(() => page.evaluate(() => {
      const { markers, paths } = window.mapTrial
      const cursor = markers.find(pin => pin.title.startsWith('Inferred position') && pin.map)
      return Boolean(cursor && paths.some(path => path.map && path.points[1] === cursor.position))
    })).toBe(true)
    await page.getByRole('button', { name: 'Coordinate plot' }).click()
    await expect.poll(() => page.evaluate(() => {
      const { markers, areas, paths } = window.mapTrial
      return markers.some(pin => pin.map || pin.click) || [...areas, ...paths].some(shape => shape.map)
    })).toBe(false)
    expect(requests).toEqual(['https://maps.googleapis.com/maps/api/js'])
    blocked = true
    await launch()
    await expect(page.getByText(/Map unavailable/)).toBeVisible()
    await expect(page.locator('.spatial-list li')).toHaveCount(4)
    await page.getByRole('button', { name: 'Coordinate plot' }).click()
    await expect(page.locator('.pin')).toHaveCount(4)
  } finally {
    await server.close()
  }
})
