// WebGL compositor for depth frames (src/depth.ts): textured planes under a perspective camera, then the HUD.
// Colour is passed through untouched (no colour management), so a flat frame matches the SVG renderer.
import * as THREE from 'three'
import { cameraPose, FOV, hash, type DepthFrame, type Plane, type Walls } from './depth'

export type Raster = (svg: string) => { pixels: Uint8Array; width: number; height: number }

/** Depth is written a hair behind the surface, so a layer lying on a solid's face isn't cut by it. */
const BACK = { polygonOffset: true, polygonOffsetFactor: 1, polygonOffsetUnits: 4 }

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

  #plane(scene: THREE.Scene, tex: THREE.Texture, [x, y, w, h]: [number, number, number, number], z: number, order: number, o: { test?: boolean; blend?: Plane['blend']; lid?: number } = {}) {
    const g = new THREE.PlaneGeometry(w, h)
    const uv = g.attributes.uv as THREE.BufferAttribute // texture rows run top-down: flip v
    for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i))
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: !!o.test, depthWrite: false,
      // resvg pixels are already premultiplied: blend them as such, without three's premultipliedAlpha (which multiplies by alpha again and darkens anything translucent)
      // screen: s + d − s·d; multiply: s·d + d·(1 − alpha)
      blending: THREE.CustomBlending, blendSrc: o.blend === 'multiply' ? THREE.DstColorFactor : THREE.OneFactor, blendDst: o.blend === 'screen' ? THREE.OneMinusSrcColorFactor : THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor }))
    m.position.set(x + w / 2, -(y + h / 2), z)
    m.renderOrder = order
    // a solid's face, drawn once more into the depth buffer only, so it hides what is behind it from any angle
    if (o.lid !== undefined) Object.assign(m.material, { colorWrite: false, depthWrite: true, alphaTest: o.lid, ...BACK })
    scene.add(m)
  }

  #walls(w: Walls, order: number) {
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(w.pos.map((p, i) => (i % 3 === 1 ? -p : p)), 3))
    g.setAttribute('color', new THREE.Float32BufferAttribute(w.rgb, 3))
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: w.opacity, ...BACK })) // back faces are culled
    m.renderOrder = order
    m.frustumCulled = false
    this.#scene.add(m)
  }

  draw(fr: DepthFrame, raster: Raster) {
    this.rasterized = 0
    const used = new Set<string>()
    for (const s of [this.#scene, this.#hud]) for (const m of [...s.children] as THREE.Mesh[]) { s.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose() }
    const { pos, target, D } = cameraPose(fr.camera, fr.size)
    this.#cam.near = D / 100; this.#cam.far = D * 100
    this.#cam.position.set(...pos); this.#cam.up.set(0, 1, 0); this.#cam.lookAt(...target)
    this.#cam.updateProjectionMatrix()
    fr.planes.forEach((p, i) => { // planes come sorted back to front; only solids write depth, so without any the order alone decides
      const tex = this.#texture(p.key, p.svg, raster, used)
      if (p.walls) this.#walls(p.walls, 3 * i)
      this.#plane(this.#scene, tex, p.rect, p.z, 3 * i + 1, { test: true, blend: p.blend })
      if (p.walls) this.#plane(this.#scene, tex, p.rect, p.z, 3 * i + 2, { test: true, lid: 0.5 * p.walls.opacity })
    })
    this.#plane(this.#hud, this.#texture(`hud:${hash(fr.hud)}`, fr.hud, raster, used), [0, 0, fr.size[0], fr.size[1]], 0, 0)
    this.renderer.setClearColor(fr.background)
    this.renderer.autoClear = true
    this.renderer.render(this.#scene, this.#cam)
    this.renderer.autoClear = false
    this.renderer.render(this.#hud, this.#hudCam)
    for (const [k, t] of this.#tex) if (!used.has(k)) { t.dispose(); this.#tex.delete(k) }
  }
}
