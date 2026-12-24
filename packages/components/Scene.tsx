import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'

export interface Point {
  id: string
  label: string
  x: number
  z: number
  active: boolean
  inferred?: boolean
}
export type Coordinate = [number, number]
export type Wall = [Coordinate, Coordinate]
export type Perspective = 'graph' | 'isometric' | 'shaded'

interface SceneProps {
  points: Point[]
  mode: Perspective
  pick: (id: string) => void
  walls?: Wall[]
  edges?: [string, string][]
}

/** A single WebGL context survives playhead updates, selections and resizes. */
export function Scene({ points, mode, pick, walls, edges }: SceneProps) {
  const container = useRef<HTMLDivElement>(null)
  const [unavailable, setUnavailable] = useState(false)
  const onPick = useRef(pick)
  const display = useRef<(items: Point[]) => void>(undefined)
  useEffect(() => { onPick.current = pick }, [pick])
  useEffect(() => {
    const host = container.current
    if (!host) return
    let renderer: THREE.WebGLRenderer
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true })
    } catch {
      setUnavailable(true)
      return
    }
    setUnavailable(false)
    const canvas = renderer.domElement
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    canvas.setAttribute('aria-hidden', 'true')
    host.append(canvas)
    const scene = new THREE.Scene()
    const camera = mode === 'isometric'
      ? new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 100)
      : new THREE.PerspectiveCamera(42, 1, 0.1, 120)
    camera.position.set(12, 12, 12)
    if (mode === 'shaded') camera.position.set(8, 10, 13)
    if (mode === 'graph') camera.position.set(1, 8, 11)
    const controls = new OrbitControls(camera, canvas)
    controls.enablePan = false
    controls.enableRotate = mode !== 'isometric'
    controls.minDistance = 6
    controls.maxDistance = 40
    controls.minZoom = 0.5
    controls.maxZoom = 3
    controls.maxPolarAngle = Math.PI * 0.48
    controls.update()
    const labels: HTMLSpanElement[] = []
    const meshes: THREE.Mesh[] = []
    const projected = new THREE.Vector3()
    const render = () => {
      renderer.render(scene, camera)
      labels.forEach((label, index) => {
        projected.copy(meshes[index].position).project(camera)
        label.hidden = Math.abs(projected.z) > 1
        label.style.left = `${(projected.x + 1) * 50}%`
        label.style.top = `${(1 - projected.y) * 50}%`
      })
    }
    controls.addEventListener('change', render)
    const grid = new THREE.GridHelper(12, 12, 0x73908e, 0x9face0)
    const sun = new THREE.DirectionalLight(0xffffff, 2.6)
    sun.position.set(2, 8, 4)
    if (mode !== 'graph') scene.add(grid)
    scene.add(sun, new THREE.HemisphereLight(0xffffff, 0x142e54, 1.8))
    const brick = new THREE.BoxGeometry(1, 1, 1)
    const structure = new THREE.MeshStandardMaterial({ color: 0x829bb4, opacity: 0.68, transparent: true })
    for (const [[x, z], [endX, endZ]] of walls ?? []) {
      const wall = new THREE.Mesh(brick, structure)
      wall.scale.set(Math.hypot(endX - x, endZ - z), mode === 'shaded' ? 1.5 : 0.6, 0.12)
      wall.position.set((x + endX) / 2 - 5, wall.scale.y / 2, (z + endZ) / 2 - 4)
      wall.rotation.y = -Math.atan2(endZ - z, endX - x)
      scene.add(wall)
    }
    const sphere = new THREE.SphereGeometry(0.39, 24, 16)
    const inferred = new THREE.OctahedronGeometry(0.45)
    const active = new THREE.MeshStandardMaterial({ color: 0x11ab91 })
    const inactive = new THREE.MeshStandardMaterial({ color: 0x667ea3 })
    const connections = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0x517480 }))
    scene.add(connections)
    display.current = items => {
      while (meshes.length > items.length) {
        scene.remove(meshes.pop()!)
        labels.pop()?.remove()
      }
      const positions = new Map<string, THREE.Vector3>()
      items.forEach((point, index) => {
        if (!meshes[index]) {
          const mesh = new THREE.Mesh(sphere, inactive)
          meshes.push(mesh)
          scene.add(mesh)
        }
        const mesh = meshes[index]
        mesh.geometry = point.inferred ? inferred : sphere
        mesh.material = point.active ? active : inactive
        mesh.position.set(point.x, mode === 'graph' ? 1 + Math.sin(point.x) : 0.52, point.z)
        mesh.scale.setScalar(point.active ? 1.5 : 1)
        mesh.userData.id = point.id
        if (mode === 'graph') {
          if (!labels[index]) {
            const label = document.createElement('span')
            label.className = 'scene-label'
            label.setAttribute('aria-hidden', 'true')
            host.append(label)
            labels.push(label)
          }
          labels[index].textContent = point.label
          labels[index].classList.toggle('selected', point.active)
        }
        positions.set(point.id, mesh.position)
      })
      const vertices: THREE.Vector3[] = []
      for (const [from, to] of edges ?? []) {
        const a = positions.get(from)
        const b = positions.get(to)
        if (a && b) vertices.push(a, b)
      }
      connections.geometry.dispose()
      connections.geometry = new THREE.BufferGeometry().setFromPoints(vertices)
      render()
    }
    let frame = 0
    let width = 0
    function fit() {
      if (!host?.clientWidth || host.clientWidth === width) return
      width = host.clientWidth
      const height = Math.round(Math.min(390, Math.max(260, width * 0.48)))
      const aspect = width / height
      if (camera instanceof THREE.OrthographicCamera) {
        camera.right = Math.max(7, 6 * aspect)
        camera.left = -camera.right
        camera.top = camera.right / aspect
        camera.bottom = -camera.top
      } else camera.aspect = aspect
      camera.updateProjectionMatrix()
      renderer.setSize(width, height)
      render()
    }
    fit()
    const resize = new ResizeObserver(() => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(fit)
    })
    resize.observe(host)
    const ray = new THREE.Raycaster()
    let press: [number, number] | undefined
    const begin = (event: PointerEvent) => { press = [event.clientX, event.clientY] }
    const choose = (event: MouseEvent) => {
      if (press && Math.hypot(event.clientX - press[0], event.clientY - press[1]) > 6) return
      const bounds = canvas.getBoundingClientRect()
      const x = (event.clientX - bounds.left) / bounds.width
      const y = (event.clientY - bounds.top) / bounds.height
      ray.setFromCamera(new THREE.Vector2(x * 2 - 1, 1 - y * 2), camera)
      const hit = ray.intersectObjects(meshes)[0]
      if (hit) onPick.current(hit.object.userData.id)
    }
    canvas.addEventListener('pointerdown', begin)
    canvas.addEventListener('click', choose)
    return () => {
      display.current = undefined
      resize.disconnect()
      cancelAnimationFrame(frame)
      for (const label of labels) label.remove()
      canvas.removeEventListener('pointerdown', begin)
      canvas.removeEventListener('click', choose)
      controls.removeEventListener('change', render)
      controls.dispose()
      canvas.remove()
      for (const resource of [grid.geometry, grid.material, sphere, inferred, active, inactive, brick,
        structure, connections.geometry, connections.material]) resource.dispose()
      renderer.dispose()
    }
  }, [mode, walls, edges])
  useEffect(() => { display.current?.(points) }, [points, mode, walls, edges])
  return <><div className="scene" ref={container} />{unavailable && <p className="empty">3D rendering is unavailable. Use the list below.</p>}</>
}
