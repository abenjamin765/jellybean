// WebGL compositor for depth frames (src/depth.ts): textured planes under a perspective camera, then the HUD.
// Colour is passed through untouched (no colour management), so a flat frame matches the SVG renderer.
import * as THREE from 'three'
import { cameraPose, FOV, type DepthFrame } from './depth'

export type Raster = (svg: string) => { pixels: Uint8Array; width: number; height: number }

export class DepthGL {
  readonly renderer: THREE.WebGLRenderer
  #scene = new THREE.Scene()
  #hud = new THREE.Scene()
  #cam: THREE.PerspectiveCamera
  #hudCam: THREE.OrthographicCamera
  #tex = new Map<string, THREE.DataTexture>()
  rasterized = 0 // planes rasterized in the last draw (the rest came from the cache)

  constructor(canvas: HTMLCanvasElement, readonly size: [number, number]) {
    THREE.ColorManagement.enabled = false
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true })
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace
    this.renderer.setPixelRatio(1)
    this.renderer.setSize(size[0], size[1], false)
    this.#cam = new THREE.PerspectiveCamera(FOV, size[0] / size[1], 1, 1e6)
    this.#hudCam = new THREE.OrthographicCamera(0, size[0], 0, -size[1], -1, 1)
  }

  #texture(key: string, svg: string, raster: Raster, used: Set<string>) {
    used.add(key)
    let t = this.#tex.get(key)
    if (!t) {
      const r = raster(svg)
      t = new THREE.DataTexture(r.pixels, r.width, r.height, THREE.RGBAFormat)
      t.colorSpace = THREE.NoColorSpace
      t.magFilter = t.minFilter = THREE.LinearFilter
      t.generateMipmaps = false
      t.needsUpdate = true
      this.#tex.set(key, t)
      this.rasterized++
    }
    return t
  }

  #plane(scene: THREE.Scene, tex: THREE.Texture, [x, y, w, h]: [number, number, number, number], z: number, order: number) {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv as THREE.BufferAttribute // texture rows run top-down: flip v
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, depthWrite: false,
      // resvg pixels are already premultiplied: blend them as such, without three's premultipliedAlpha (which multiplies by alpha again and darkens anything translucent)
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }))
    m.position.set(x + w / 2, -(y + h / 2), z)
    m.renderOrder = order
    scene.add(m)
  }

  draw(fr: DepthFrame, raster: Raster) {
    this.rasterized = 0
    const used = new Set<string>()
    for (const s of [this.#scene, this.#hud]) for (const m of [...s.children] as THREE.Mesh[]) { s.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose() }
    const { pos, target, D } = cameraPose(fr.camera, fr.size)
    this.#cam.near = D / 100; this.#cam.far = D * 100
    this.#cam.position.set(...pos); this.#cam.up.set(0, 1, 0); this.#cam.lookAt(...target)
    this.#cam.updateProjectionMatrix()
    fr.planes.forEach((p, i) => this.#plane(this.#scene, this.#texture(p.key, p.svg, raster, used), p.rect, p.z, i)) // planes come sorted back to front
    this.#plane(this.#hud, this.#texture(`hud:${fr.hud.length}:${fr.hud.slice(-400)}`, fr.hud, raster, used), [0, 0, fr.size[0], fr.size[1]], 0, 0)
    this.renderer.setClearColor(fr.background)
    this.renderer.autoClear = true
    this.renderer.render(this.#scene, this.#cam)
    this.renderer.autoClear = false
    this.renderer.render(this.#hud, this.#hudCam)
    for (const [k, t] of this.#tex) if (!used.has(k)) { t.dispose(); this.#tex.delete(k) }
  }
}
