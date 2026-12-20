// <ui-production src="production.json" autoplay loop assets="/">: a framework-free web player.
// The clock only drives `t`; every frame is evaluate(t) → renderSVG, the same path as export.
import { evaluate } from './timeline'
import { renderSVG } from './render-svg'
import type { Compiled } from './model'

const css = `
:host { display: block; position: relative; font: 13px/1.2 system-ui, sans-serif; color: #1b1d29 }
.view svg { display: block; width: 100%; height: auto }
.bar { display: flex; align-items: center; gap: 10px; padding: 8px 4px }
button { all: unset; cursor: pointer; width: 28px; height: 28px; display: grid; place-items: center; border-radius: 6px }
button:focus-visible, input:focus-visible { outline: 2px solid #6d5dfc; outline-offset: 2px }
input { flex: 1; accent-color: #6d5dfc }
.time { font-variant-numeric: tabular-nums; min-width: 92px; text-align: right; color: #5b5f73 }`
const ICON = { play: '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 1.5v11l9-5.5z" fill="currentColor"/></svg>', pause: '<svg width="14" height="14" viewBox="0 0 14 14"><path d="M3 1.5h3v11H3zM8 1.5h3v11H8z" fill="currentColor"/></svg>' }
const fmt = (ms: number) => `${(ms / 1000).toFixed(2)}s`
const loadedFonts = new Set<string>()

export class UIProduction extends HTMLElement {
  static observedAttributes = ['src']
  #c: Compiled | null = null
  #t = 0
  #playing = false
  #raf = 0
  #last = 0
  #root = this.attachShadow({ mode: 'open' })
  #view!: HTMLDivElement
  #toggle!: HTMLButtonElement
  #scrub!: HTMLInputElement
  #time!: HTMLSpanElement
  #reduced = matchMedia('(prefers-reduced-motion: reduce)')

  connectedCallback() {
    this.#root.innerHTML = `<style>${css}</style><div class="view" role="img"></div><div class="bar" part="controls">
      <button class="toggle" aria-label="Play">${ICON.play}</button>
      <input type="range" min="0" max="0" step="1" value="0" aria-label="Seek">
      <span class="time" aria-hidden="true"></span></div>`
    this.#view = this.#root.querySelector('.view')!
    this.#toggle = this.#root.querySelector('.toggle')!
    this.#scrub = this.#root.querySelector('input')!
    this.#time = this.#root.querySelector('.time')!
    this.#toggle.onclick = () => (this.#playing ? this.pause() : this.play())
    this.#scrub.oninput = () => { this.pause(); this.seek(+this.#scrub.value) }
    this.tabIndex = this.tabIndex < 0 ? 0 : this.tabIndex
    this.addEventListener('keydown', this.#key)
    if (this.getAttribute('src')) this.#load()
  }

  disconnectedCallback() {
    cancelAnimationFrame(this.#raf)
    this.#playing = false
    this.removeEventListener('keydown', this.#key)
  }

  attributeChangedCallback(_: string, old: string | null, now: string | null) {
    if (this.isConnected && old !== now && now) this.#load()
  }

  /** Set a compiled production directly (no fetch). */
  set production(c: Compiled) {
    this.#c = c
    this.#fonts(c)
    this.#view.setAttribute('aria-label', this.getAttribute('aria-label') ?? 'Animated product illustration')
    this.#scrub.max = String(c.duration)
    // Reduced motion: show the poster and wait for an explicit play.
    const autoplay = this.hasAttribute('autoplay') && !this.#reduced.matches
    this.seek(autoplay ? 0 : c.poster)
    if (autoplay) this.play()
    this.dispatchEvent(new Event('load'))
  }
  get production(): Compiled | null { return this.#c }
  get duration() { return this.#c?.duration ?? 0 }
  get currentTime() { return this.#t }
  get paused() { return !this.#playing }

  play() {
    if (!this.#c || this.#playing) return
    if (this.#t >= this.#c.duration) this.#t = 0
    this.#playing = true
    this.#last = performance.now()
    this.#raf = requestAnimationFrame(this.#tick)
    this.#sync()
  }
  pause() {
    this.#playing = false
    cancelAnimationFrame(this.#raf)
    this.#sync()
  }
  seek(ms: number) {
    if (!this.#c) return
    this.#t = Math.max(0, Math.min(this.#c.duration, ms))
    this.#draw()
  }

  async #load() {
    const src = new URL(this.getAttribute('src')!, document.baseURI)
    const res = await fetch(src)
    if (!res.ok) throw new Error(`ui-production: ${src} → ${res.status}`)
    this.production = await res.json()
  }

  #fonts(c: Compiled) {
    const base = new URL(this.getAttribute('assets') ?? './', document.baseURI)
    for (const f of c.fonts) {
      const url = new URL(f.src, base).href
      if (loadedFonts.has(url)) continue
      loadedFonts.add(url)
      const face = new FontFace(f.family, `url(${url})`, { weight: String(f.weight), style: f.style ?? 'normal' })
      document.fonts.add(face)
      face.load().then(() => this.#draw(), () => console.warn(`ui-production: font failed ${url}`))
    }
    // images: decoded once up front so the per-frame redraw reuses them instead of flashing
    for (const src of c.images ?? []) {
      const im = new Image()
      im.src = new URL(src, base).href
      im.decode().then(() => this.#draw(), () => console.warn(`ui-production: image failed ${im.src}`))
    }
  }
  #href = (src: string) => new URL(src, new URL(this.getAttribute('assets') ?? './', document.baseURI)).href

  #tick = (now: number) => {
    if (!this.#playing || !this.#c) return
    this.#t += now - this.#last
    this.#last = now
    if (this.#t >= this.#c.duration) {
      if (this.hasAttribute('loop') || this.#c.loop) this.#t %= this.#c.duration
      else { this.#t = this.#c.duration; this.pause() }
    }
    this.#draw()
    if (this.#playing) this.#raf = requestAnimationFrame(this.#tick)
  }

  #draw() {
    if (!this.#c) return
    // ponytail: full innerHTML per frame (~40 nodes here); switch to attribute patching if scenes grow.
    this.#view.innerHTML = renderSVG(this.#c, evaluate(this.#c, this.#t), { href: this.#href })
    this.#scrub.value = String(Math.round(this.#t))
    this.#scrub.setAttribute('aria-valuetext', fmt(this.#t))
    this.#time.textContent = `${fmt(this.#t)} / ${fmt(this.#c.duration)}`
    this.dispatchEvent(new Event('timeupdate'))
  }

  #sync() {
    this.#toggle.innerHTML = this.#playing ? ICON.pause : ICON.play
    this.#toggle.setAttribute('aria-label', this.#playing ? 'Pause' : 'Play')
  }

  #key = (e: KeyboardEvent) => {
    // native controls handle their own keys (space on the button, arrows on the range)
    if (e.composedPath()[0] !== this) return
    const step = e.shiftKey ? 100 : 1000
    if (e.key === ' ' || e.key === 'k') this.#playing ? this.pause() : this.play()
    else if (e.key === 'ArrowRight') { this.pause(); this.seek(this.#t + step) }
    else if (e.key === 'ArrowLeft') { this.pause(); this.seek(this.#t - step) }
    else if (e.key === 'Home') { this.pause(); this.seek(0) }
    else if (e.key === 'End') { this.pause(); this.seek(this.duration) }
    else return
    e.preventDefault()
  }
}

if (!customElements.get('ui-production')) customElements.define('ui-production', UIProduction)
