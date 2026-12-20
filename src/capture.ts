// Product capture: a live page (or a page saved from the user's own browser) → a structured, data-only spec:
// design tokens, fonts (with the nearest bundled substitute), and component trees with named parts, measured
// interaction states (hover / focus / pressed, forced through the DevTools protocol, no clicks) and semantic actions.
// Captures values and structure only: images are recorded as slots (size, alt), never downloaded.
//
// Politeness: a URL is fetched only if the site's robots.txt allows generic agents; saved pages are loaded
// offline (every non-file request is blocked), so nothing reaches the product's servers.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { chromium, type Page } from 'playwright'

export type Pad4 = [number, number, number, number]
export interface CStyle {
  fill?: string; stroke?: string; strokeWidth?: number; radius?: number; shadow?: string; opacity?: number
  color?: string; font?: { size: number; weight: number; family: string; lineHeight?: number; style?: string; /** text-align, when not start */ align?: 'center' | 'end'; letterSpacing?: number }
  decoration?: string; outline?: string
}
export interface CNode {
  /** Part name, unique among siblings: from test ids, aria labels, BEM classes, role or tag. */
  name: string
  tag: string
  role?: string
  /** Inline text (the element's whole text when its content is inline). */
  text?: string
  /** Text that wraps: lines measured on the page. */
  lines?: number
  /** List items: a stable identity (data key/id, the record its link opens, else its text), so morphs match rows by key */
  key?: string
  /** flex-grow > 0 in a flex row: takes the row's leftover width (emitted as width 'fill') */
  grow?: boolean
  /** its width is its content's (shrink-to-fit: inline-flex islands, pills, buttons), so the generator leaves the width auto */
  hug?: boolean
  /** the space before it in its row is flexible (justify-content: space-*, an auto margin): it grows with the row */
  flexBefore?: boolean
  /** Widest measured line: wrapping there reproduces the page's breaks (text-wrap: balance, max-width in ch). */
  lineWidth?: number
  box: [number, number, number, number]
  layout?: { dir: 'row' | 'column' | 'free'; /** Smallest gap between children; larger ones are recorded by the children's boxes. */ gap: number; pad: Pad4; align: 'start' | 'center' | 'end'; justify: 'start' | 'center' | 'end' }
  style: CStyle
  image?: { alt: string; kind: 'img' | 'svg' | 'role-img'; /** an inline SVG (logo, icon) as a transparent PNG, relative to the spec */ asset?: string }
  actions: ('click' | 'type' | 'select' | 'open' | 'toggle')[]
  aria?: Record<string, string>
  /** Measured interaction states: changed styles of this node and its descendants (by relative part path). */
  states?: Partial<Record<'hover' | 'focus' | 'pressed', Record<string, Partial<CStyle>>>>
  children: CNode[]
}
export interface Component { name: string; selector: string; tree: CNode; shot?: string; /** the same rectangle with the component hidden: what it sits on */ backdrop?: string; /** the whole screen with its UI hidden (gradients, page colour) */ pageBackdrop?: string }
export interface FontUse { family: string; stack: string; weights: number[]; substitute: string; exact: boolean }
export interface Tokens {
  roles: Record<'page' | 'surface' | 'ink' | 'muted' | 'line' | 'primary' | 'primaryInk', string | undefined>
  colors: { value: string; use: 'background' | 'text' | 'border'; weight: number }[]
  type: { size: number; weight: number; lineHeight?: number; count: number }[]
  radii: { value: number; count: number }[]
  shadows: { value: string; count: number }[]
  spacing: { value: number; count: number }[]
}
export interface ProductSpec { source: string; captured: string; title: string; viewport: [number, number]; tokens: Tokens; fonts: FontUse[]; components: Component[]; shot?: string; /** the viewport with the UI hidden */ backdrop?: string }

/** Bundled fonts the engine can render; everything else maps to the nearest one (noted as not exact). */
const BUNDLED = ['Inter']
export const substitute = (stack: string) => {
  const first = stack.split(',')[0].trim().replace(/^["']|["']$/g, '')
  return BUNDLED.find((b) => b.toLowerCase() === first.toLowerCase()) ?? 'Inter'
}

/** Minimal robots.txt check for generic agents (`User-agent: *`): longest matching Allow/Disallow wins. */
export function robotsAllows(robots: string, path: string): boolean {
  let inStar = false, best = { len: -1, allow: true }, sawGroupLine = false
  for (const raw of robots.split(/\r?\n/)) {
    const line = raw.replace(/#.*/, '').trim()
    const m = line.match(/^([\w-]+)\s*:\s*(.*)$/)
    if (!m) continue
    const [k, v] = [m[1].toLowerCase(), m[2].trim()]
    if (k === 'user-agent') { if (sawGroupLine) { inStar = false; sawGroupLine = false } if (v === '*') inStar = true; continue }
    sawGroupLine = true
    if (!inStar || (k !== 'allow' && k !== 'disallow') || !v) continue
    const re = new RegExp('^' + v.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\\\$$/, '$'))
    if (re.test(path) && v.length > best.len) best = { len: v.length, allow: k === 'allow' }
  }
  return best.allow
}

async function open(source: string, viewport: [number, number], storageState?: string, css?: string) {
  const browser = await chromium.launch()
  const page = await browser.newPage({ viewport: { width: viewport[0], height: viewport[1] }, deviceScaleFactor: 1, storageState, bypassCSP: true }) // read-only capture: our injected CSS (fonts, no transitions) must get past the app's CSP
  await page.addInitScript('window.__name = (f) => f') // tsx keepNames helper, referenced inside evaluate()
  const file = !/^https?:/.test(source)
  if (file) {
    // saved page: offline. Only local files and inline data load; nothing reaches the product's servers.
    await page.route('**/*', (r) => (/^(file|data|blob):/.test(r.request().url()) ? r.continue() : r.abort()))
    await page.goto(pathToFileURL(resolve(source)).href, { waitUntil: 'load' })
  } else {
    const u = new URL(source)
    const robots = await fetch(new URL('/robots.txt', u)).then((r) => (r.ok ? r.text() : ''), () => '')
    if (!robotsAllows(robots, u.pathname + u.search)) {
      await browser.close()
      throw new Error(`robots.txt at ${u.origin} disallows automated access to ${u.pathname}. Save the page from your own browser and capture the file instead.`)
    }
    await page.goto(source, { waitUntil: 'load', timeout: 45000 })
    await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}) // apps that poll never go idle
  }
  if (css) await page.addStyleTag({ content: css })
  await page.evaluate(() => document.fonts.ready)
  await page.waitForTimeout(400) // entrance transitions settle
  return { browser, page }
}

/** Capture a page. `components` maps names to CSS selectors; without it, components are detected (nav, dialogs, repeated list items, main sections). */
export async function capture(source: string, o: { components?: Record<string, string>; viewport?: [number, number]; outDir?: string; states?: boolean; /** a Playwright storage-state file: capture signed-in screens of your own app */ storageState?: string; /** extra CSS injected before capture (e.g. to force a font) */ css?: string } = {}): Promise<ProductSpec> {
  const viewport = o.viewport ?? [1280, 900]
  const { browser, page } = await open(source, viewport, o.storageState, o.css)
  if (o.components) await page.waitForSelector(Object.values(o.components)[0], { timeout: 10000 }).catch(() => {})
  try {
    const raw = await page.evaluate(walk, { components: o.components ?? null })
    if (o.states !== false) await measureStates(page, raw.components.map((c) => c.tree))
    if (o.outDir) { // inline SVGs (logos, icons) become transparent PNGs: the engine draws images, not arbitrary SVG
      mkdirSync(`${o.outDir}/assets`, { recursive: true })
      const svgs = (n: RawNode): RawNode[] => n.image?.kind === 'svg' ? [n] : n.children.flatMap(svgs)
      for (const c of raw.components) for (const n of svgs(c.tree as RawNode)) {
        const file = `assets/${c.name}.${n.i}.png`
        if (await page.locator(`[data-jb-i~="${n.i}"]`).first().screenshot({ path: `${o.outDir}/${file}`, omitBackground: true }).then(() => true, () => false)) n.image!.asset = file
      }
    }
    const spec: ProductSpec = {
      source, captured: new Date().toISOString(), title: await page.title(), viewport,
      tokens: raw.tokens as Tokens,
      fonts: raw.fonts.map((f) => ({ ...f, substitute: substitute(f.stack), exact: BUNDLED.some((b) => f.stack.toLowerCase().startsWith(b.toLowerCase()) || f.stack.toLowerCase().startsWith(`"${b.toLowerCase()}`)) })),
      components: raw.components.map(({ name, selector, tree }) => ({ name, selector, tree: strip(tree) })),
    }
    if (o.outDir) {
      mkdirSync(o.outDir, { recursive: true })
      spec.shot = 'page.png'
      await page.screenshot({ path: `${o.outDir}/page.png` })
      for (const c of spec.components) {
        const el = page.locator(c.selector).first()
        if (!(await el.count())) continue
        c.shot = `${c.name}.png`
        await el.screenshot({ path: `${o.outDir}/${c.shot}` }).catch(() => { c.shot = undefined })
        if (!c.shot) continue
        // the backdrop plate: the same rectangle with the component invisible (gradients, glass, whatever sits behind it)
        const before = await el.evaluate((e: HTMLElement) => { const v = e.style.opacity; e.style.setProperty('opacity', '0', 'important'); return v })
        c.backdrop = `${c.name}.backdrop.png`
        await el.screenshot({ path: `${o.outDir}/${c.backdrop}`, animations: 'disabled' }).catch(() => { c.backdrop = undefined })
        await el.evaluate((e: HTMLElement, v: string) => { e.style.opacity = v }, before)
      }
      // the page backdrop: everything smaller than most of the viewport made transparent, so only page-sized layers
      // (wrappers, their fixed ::before gradients, the body) remain
      await page.evaluate(() => { const a = innerWidth * innerHeight; for (const e of Array.from(document.body.querySelectorAll('*'))) { const r = e.getBoundingClientRect(); if (r.width * r.height < 0.6 * a) (e as HTMLElement).style.setProperty('opacity', '0', 'important') } })
      spec.backdrop = 'backdrop.png'
      await page.screenshot({ path: `${o.outDir}/backdrop.png`, animations: 'disabled' })
      for (const c of spec.components) c.pageBackdrop = 'backdrop.png'
      writeFileSync(`${o.outDir}/spec.json`, JSON.stringify(spec, null, 1))
    }
    return spec
  } finally { await browser.close() }
}

type RawNode = CNode & { i: number; children: RawNode[] }
const strip = (n: RawNode): CNode => { const { i: _i, children, ...rest } = n; return { ...rest, children: children.map(strip) } }

/** Force :hover / :focus / :active through the DevTools protocol (no events, no clicks, no navigation) and record what changed. */
async function measureStates(page: Page, trees: RawNode[]) {
  const cdp = await page.context().newCDPSession(page)
  await cdp.send('DOM.enable'); await cdp.send('CSS.enable')
  // transitions off: forced states must be read at their end value, not the first frame of a fade
  await page.addStyleTag({ content: '*, *::before, *::after { transition: none !important; animation: none !important; }' })
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: false })
  const targets: RawNode[] = []
  // controls, and list rows: a row's own :hover (row highlight) is not forced by hovering the link inside it
  const visit = (n: RawNode) => { if (n.actions.length || n.tag === 'li' || /^(row|listitem|option)$/.test(n.role ?? '')) targets.push(n); n.children.forEach(visit) }
  trees.forEach(visit)
  for (const n of targets.slice(0, 160)) {
    const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-jb-i~="${n.i}"]` })
    if (!nodeId) continue
    const before = await page.evaluate(snapshot, n.i)
    for (const [state, pseudo] of [['hover', ['hover']], ['focus', ['focus', 'focus-visible', 'focus-within']], ['pressed', ['hover', 'active']]] as const) {
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [...pseudo] })
      // a row's pressed look often keys off its main control being :active (li:has(> a:active))
      const inner = state === 'pressed' && !n.actions.length ? n.children.find((c) => c.actions.length) : undefined
      const innerId = inner ? (await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector: `[data-jb-i~="${(inner as RawNode).i}"]` })).nodeId : 0
      if (innerId) await cdp.send('CSS.forcePseudoState', { nodeId: innerId, forcedPseudoClasses: ['hover', 'active'] })
      const after = await page.evaluate(snapshot, n.i)
      await cdp.send('CSS.forcePseudoState', { nodeId, forcedPseudoClasses: [] })
      if (innerId) await cdp.send('CSS.forcePseudoState', { nodeId: innerId, forcedPseudoClasses: [] })
      const diff: Record<string, Partial<CStyle>> = {}
      for (const [path, s] of Object.entries(after)) {
        const b = before[path] ?? {}, d: Record<string, unknown> = {}
        for (const k of Object.keys(s) as (keyof CStyle)[]) if (JSON.stringify(s[k]) !== JSON.stringify(b[k])) d[k] = s[k]
        if (Object.keys(d).length) diff[path] = d as Partial<CStyle>
      }
      for (const [path, d] of Object.entries(diff)) { if (d.outline === '1px #005fcc') delete d.outline; if (!Object.keys(d).length) delete diff[path] } // the browser's default ring, not the product's
      if (Object.keys(diff).length) (n.states ??= {})[state] = diff
    }
  }
  await cdp.detach()
}

// ---- in-page code (runs in the browser; self-contained) ----

/** Paint styles of a captured node and its captured descendants, keyed by relative part path. */
function snapshot(i: number): Record<string, Partial<CStyle>> {
  const rgb = (c: string) => { const k = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); const m = k ? [c, String(+k[1] * 255), String(+k[2] * 255), String(+k[3] * 255), k[4]] : c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); if (!m) return undefined; const a = m[4] === undefined ? 1 : +m[4]; if (a === 0) return undefined; const h = (v: string) => Math.round(+v).toString(16).padStart(2, '0'); return `#${h(m[1])}${h(m[2])}${h(m[3])}${a < 1 ? h(String(a * 255)) : ''}` }
  const root = document.querySelector(`[data-jb-i~="${i}"]`)!
  const out: Record<string, Partial<CStyle>> = {}
  const one = (el: Element, path: string) => {
    const s = getComputedStyle(el)
    out[path] = { fill: rgb(s.backgroundColor), stroke: +parseFloat(s.borderTopWidth) && s.borderTopStyle !== 'none' ? rgb(s.borderTopColor) : undefined, strokeWidth: parseFloat(s.borderTopWidth) || undefined, color: rgb(s.color), shadow: s.boxShadow === 'none' ? undefined : s.boxShadow, opacity: +s.opacity === 1 ? undefined : +s.opacity, decoration: s.textDecorationLine === 'none' ? undefined : s.textDecorationLine, outline: s.outlineStyle === 'none' || !parseFloat(s.outlineWidth) ? undefined : `${s.outlineWidth} ${rgb(s.outlineColor)}`, font: { size: parseFloat(s.fontSize), weight: +s.fontWeight, family: '' } }
    for (const ch of Array.from(el.children)) { const name = ch.getAttribute('data-jb-name'); if (name) one(ch, path ? `${path}.${name}` : name) }
  }
  one(root, '')
  return out
}

function walk(o: { components: Record<string, string> | null }) {
  const rgb = (c: string) => { const k = c.match(/color\(srgb ([\d.]+) ([\d.]+) ([\d.]+)(?: \/ ([\d.]+))?\)/); const m = k ? [c, String(+k[1] * 255), String(+k[2] * 255), String(+k[3] * 255), k[4]] : c.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)/); if (!m) return undefined; const a = m[4] === undefined ? 1 : +m[4]; if (a === 0) return undefined; const h = (v: string) => Math.round(+v).toString(16).padStart(2, '0'); return `#${h(m[1])}${h(m[2])}${h(m[3])}${a < 1 ? h(String(a * 255)) : ''}` }
  // rgba ink over white, flattened (pages often use rgba(0,0,0,.9) text)
  // translucent colours are flattened over the page colour (white pages, dark glass UIs alike)
  const base = rgb(getComputedStyle(document.body).backgroundColor) ?? rgb(getComputedStyle(document.documentElement).backgroundColor) ?? '#ffffff'
  const over = (c: string | undefined, under: string) => { if (!c || c.length !== 9) return c; const a = parseInt(c.slice(7), 16) / 255; const ch = (k: number) => Math.round(parseInt(c.slice(k, k + 2), 16) * a + parseInt(under.slice(k, k + 2), 16) * (1 - a)).toString(16).padStart(2, '0'); return `#${ch(1)}${ch(3)}${ch(5)}` }
  // the colour behind an element: its ancestors' backgrounds composited over the page
  const behindCache = new Map<Element, string>()
  const behind = (el: Element | null): string => {
    if (!el || el === document.documentElement) return base
    const hit = behindCache.get(el); if (hit) return hit
    const under = behind(el.parentElement), own = rgb(getComputedStyle(el).backgroundColor)
    const v = own ? over(own, under)! : under
    behindCache.set(el, v); return v
  }
  let current: Element | null = null // the element whose colours are being flattened
  const flat = (c: string | undefined) => over(c, current ? behind(current.parentElement ?? null) : base)
  const flatText = (c: string | undefined, el: Element) => over(c, behind(el))
  const hist = new Map<string, Map<string, number>>()
  const add = (k: string, v: string | number | undefined, w = 1) => { if (v === undefined || v === '') return; const m = hist.get(k) ?? new Map(); hist.set(k, m); m.set(String(v), (m.get(String(v)) ?? 0) + w) }
  const visible = (el: Element) => { const r = el.getBoundingClientRect(), s = getComputedStyle(el); return r.width > 1 && r.height > 1 && s.visibility !== 'hidden' && s.display !== 'none' && +s.opacity > 0 && s.clipPath !== 'inset(50%)' && !/rect\(0px,? 0px,? 0px,? 0px\)/.test(s.clip) } // sr-only text is not drawn

  // tokens: page-wide histograms (area-weighted backgrounds; counts elsewhere)
  for (const el of Array.from(document.querySelectorAll('body, body *'))) {
    if (!visible(el)) continue
    const r = el.getBoundingClientRect(), s = getComputedStyle(el)
    if (r.top > innerHeight * 3) continue
    const area = Math.round((Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight * 3)) / 100)
    current = el
    const bg = rgb(s.backgroundColor); if (bg) add('bg', flat(bg), area)
    const own = Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())
    if (own) { add('text', flatText(rgb(s.color), el)); add('type', `${parseFloat(s.fontSize)}/${s.fontWeight}/${s.lineHeight === 'normal' ? '' : parseFloat(s.lineHeight)}`); add('font', `${s.fontFamily}|${s.fontWeight}`) }
    if (parseFloat(s.borderTopWidth) && s.borderTopStyle !== 'none') add('border', flat(rgb(s.borderTopColor)))
    if (parseFloat(s.borderBottomWidth) && s.borderBottomStyle !== 'none') add('border', flat(rgb(s.borderBottomColor)))
    const rad = parseFloat(s.borderTopLeftRadius); if (rad) add('radius', s.borderTopLeftRadius.endsWith('%') ? 999 : Math.min(rad, 999))
    if (s.boxShadow !== 'none') add('shadow', s.boxShadow)
    for (const v of [s.paddingTop, s.paddingLeft, s.rowGap, s.columnGap]) { const n = parseFloat(v); if (n > 0) add('space', n) }
    const btn = el.tagName === 'BUTTON' || el.getAttribute('role') === 'button'
    if (btn && bg) { add('primary', flat(bg)); add('primaryInk', flatText(rgb(s.color), el)) }
  }
  current = null
  const top = (k: string) => [...(hist.get(k) ?? new Map()).entries()].sort((a, b) => b[1] - a[1])
  const lum = (c: string) => { const v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16) / 255); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
  const sat = (c: string) => { const v = [1, 3, 5].map((k) => parseInt(c.slice(k, k + 2), 16)); return Math.max(...v) - Math.min(...v) }
  const bgs = top('bg').map(([c]) => c), texts = top('text').map(([c]) => c)
  const page = base.slice(0, 7)
  const dark = lum(page) < 0.4
  // light and dark themes: ink contrasts most with the page, muted is a quieter grey, surfaces sit just off the page
  const far = (c: string) => Math.abs(lum(c) - lum(page))
  const ink = [...texts].slice(0, 6).sort((a, b) => far(b) - far(a))[0] ?? texts[0]
  const roles = {
    page, surface: bgs.find((c) => c !== page && (dark ? lum(c) > lum(page) && lum(c) < 0.35 : lum(c) > 0.85)) ?? (dark ? page : '#ffffff'),
    ink, muted: texts.find((c) => c !== ink && sat(c) < 40 && far(c) > 0.25 && far(c) < far(ink) - 0.1),
    line: top('border').map(([c]) => c).find((c) => far(c) > 0.03 && far(c) < 0.5), primary: top('primary').map(([c]) => c).find((c) => sat(c) > 60) ?? texts.find((c) => sat(c) > 80) ?? top('primary').map(([c]) => c).find((c) => far(c) > 0.5),
    primaryInk: undefined as string | undefined,
  }
  roles.primaryInk = roles.primary && lum(roles.primary) < 0.5 ? '#ffffff' : dark ? page : roles.ink
  const tokens = {
    roles,
    colors: [...top('bg').slice(0, 10).map(([value, weight]) => ({ value, use: 'background', weight })), ...top('text').slice(0, 10).map(([value, weight]) => ({ value, use: 'text', weight })), ...top('border').slice(0, 6).map(([value, weight]) => ({ value, use: 'border', weight }))],
    type: top('type').slice(0, 16).map(([k, count]) => { const [size, weight, lh] = k.split('/'); return { size: +size, weight: +weight, lineHeight: lh ? +lh : undefined, count } }),
    radii: top('radius').slice(0, 8).map(([v, count]) => ({ value: +v, count })),
    shadows: top('shadow').slice(0, 6).map(([value, count]) => ({ value, count })),
    spacing: top('space').slice(0, 12).map(([v, count]) => ({ value: +v, count })),
  }
  const fonts = new Map<string, Set<number>>()
  for (const [k] of top('font')) { const [stack, w] = k.split('|'); (fonts.get(stack) ?? fonts.set(stack, new Set()).get(stack)!).add(+w) }

  // components
  let counter = 0
  const hashy = (c: string) => (c.match(/\d/g)?.length ?? 0) >= 2 || /^(css|sc|jsx|emotion)-/.test(c) || /^_[\w-]{4,}$/.test(c) || /^[a-zA-Z]{5,8}$/.test(c) && /[A-Z]/.test(c.slice(1)) && /[a-z]/.test(c)
  const utility = (c: string) => /^(t|m|p|mt|mb|ml|mr|pt|pb|pl|pr|mh|mv|ph|pv|w|h)-?\d|^(display|flex|align|justify|text|font|visually|hidden|sr-only|full|relative|absolute|block|inline)/.test(c)
  const kebab = (s: string) => s.replace(/([a-z])([A-Z])/g, '$1-$2').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 32)
  // a design-system namespace (sh-list-row, clio-section, nv-card): the short leading segment says nothing about the part
  const blocks = new Set<string>()
  for (const e of Array.from(document.querySelectorAll('[class]'))) for (const c of Array.from(e.classList)) blocks.add(c.split('__')[0].split('--')[0])
  const perPrefix = new Map<string, number>()
  for (const b of blocks) { const m = b.match(/^([a-z]{1,5})-./); if (m) perPrefix.set(m[1], (perPrefix.get(m[1]) ?? 0) + 1) }
  const unprefix = (c: string) => { const m = c.match(/^([a-z]{1,5})-(.{3,})$/); return m && (perPrefix.get(m[1]) ?? 0) >= 4 ? m[2] : c }
  const nameOf = (el: Element): string => {
    for (const a of ['data-test-id', 'data-testid', 'data-test', 'data-control-name']) { const v = el.getAttribute(a); if (v) return kebab(v) }
    const classes = Array.from(el.classList).filter((c) => !hashy(c) && !utility(c))
    const bem = classes.find((c) => c.includes('__'))
    if (bem) return kebab(bem.split('__').pop()!.split('--')[0])
    const aria = el.getAttribute('aria-label'); if (aria && aria.split(/\s+/).length <= 3) return kebab(aria)
    if (el.id && !hashy(el.id)) return kebab(el.id)
    // controls are named by what they say ("Save", "Easy Apply") before generic block classes
    const label = (el as HTMLElement).innerText?.trim()
    if (el.matches('button, a[href], [role=button], [role=tab], [role=menuitem]') && label && label.split(/\s+/).length <= 3) return kebab(label)
    const block = classes.find((c) => !c.includes('--')); if (block) return kebab(unprefix(block))
    const role = el.getAttribute('role'); if (role) return kebab(role)
    const t = el.tagName.toLowerCase()
    return ({ a: 'link', img: 'image', svg: 'icon', h1: 'title', h2: 'title', h3: 'title', h4: 'title', p: 'text', li: 'item', ul: 'list', ol: 'list', input: 'input', textarea: 'input', button: 'button', nav: 'nav', span: 'text', div: 'box', section: 'section', form: 'form', label: 'label' } as Record<string, string>)[t] ?? t
  }
  const actionsOf = (el: Element): CNode['actions'] => {
    const t = el.tagName, role = el.getAttribute('role'), type = (el.getAttribute('type') ?? '').toLowerCase(), a: CNode['actions'] = []
    if (t === 'INPUT' && (type === 'checkbox' || type === 'radio') || role === 'checkbox' || role === 'radio' || role === 'switch') a.push('toggle')
    else if (t === 'INPUT' && !['button', 'submit', 'reset', 'hidden'].includes(type) || t === 'TEXTAREA' || (el as HTMLElement).isContentEditable && !el.parentElement?.isContentEditable || role === 'textbox' || role === 'searchbox') a.push('type')
    else if (t === 'SELECT' || role === 'combobox' || role === 'listbox' || role === 'tab' || role === 'option' || el.hasAttribute('aria-selected')) a.push('select')
    if (el.hasAttribute('aria-expanded') || el.hasAttribute('aria-haspopup') || t === 'SUMMARY') a.push('open')
    if (!a.length && (t === 'BUTTON' || t === 'A' && el.hasAttribute('href') || role === 'button' || role === 'link' || role === 'menuitem' || t === 'INPUT')) a.push('click')
    return a
  }
  const INLINE = new Set(['inline', 'inline-block', 'contents'])
  const inlineOnly = (el: Element): boolean => Array.from(el.children).every((c) => INLINE.has(getComputedStyle(c).display) && !c.matches('img,svg,input,button,textarea,select') && inlineOnly(c))
  const ownText = (el: Element) => Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent!.trim())

  const c2 = (v: number) => Math.round(v * 100) / 100 // boxes keep sub-pixel precision: integer rounding piles up down a list
  const edges = (r: DOMRect, ox: number, oy: number): [number, number, number, number] => { const x = c2(r.left - ox), y = c2(r.top - oy); return [x, y, c2(r.right - ox - x), c2(r.bottom - oy - y)] }
  const node = (el: Element, ox: number, oy: number): RawNode | null => {
    if (!visible(el)) return null
    const s = getComputedStyle(el), r = el.getBoundingClientRect()
    current = el
    const i = counter++
    el.setAttribute('data-jb-i', `${el.getAttribute('data-jb-i') ?? ''} ${i}`.trim()) // an element can be in two components
    const style: CStyle = {
      fill: rgb(s.backgroundColor), /* translucent fills (glass) keep their alpha: #rrggbbaa */ radius: parseFloat(s.borderTopLeftRadius) ? (s.borderTopLeftRadius.endsWith('%') ? Math.min(r.width, r.height) / 2 : parseFloat(s.borderTopLeftRadius)) : undefined,
      stroke: parseFloat(s.borderTopWidth) && s.borderTopStyle !== 'none' ? flatText(rgb(s.borderTopColor), el) : parseFloat(s.borderBottomWidth) && s.borderBottomStyle !== 'none' ? flatText(rgb(s.borderBottomColor), el) : undefined,
      strokeWidth: parseFloat(s.borderTopWidth) || parseFloat(s.borderBottomWidth) || undefined,
      shadow: s.boxShadow === 'none' ? undefined : s.boxShadow, opacity: +s.opacity < 1 ? +s.opacity : undefined,
    }
    // a ring drawn as an inset box-shadow with spread and no blur (glass buttons) is a border
    if (!style.stroke) { const ring = s.boxShadow.match(/(rgba?\([^)]*\)) 0px 0px 0px ([\d.]+)px inset/); if (ring) { style.stroke = flatText(rgb(ring[1]), el); style.strokeWidth = +ring[2] } }
    // a border on one side only (list dividers) is recorded as the bottom/top divider, not a full ring
    const sides = ['Top', 'Right', 'Bottom', 'Left'].filter((k) => parseFloat(s.getPropertyValue(`border-${k.toLowerCase()}-width`)) && s.getPropertyValue(`border-${k.toLowerCase()}-style`) !== 'none')
    const n: RawNode = { i, name: nameOf(el), tag: el.tagName.toLowerCase(), box: edges(r, ox, oy), style, actions: actionsOf(el), children: [] }
    if (sides.length && sides.length < 4) n.aria = { ...(n.aria ?? {}), borders: sides.join(',').toLowerCase() }
    // a hairline drawn by ::before/::after at the top or bottom edge (Lucent's list dividers) is a one-sided border too
    else if (!sides.length) for (const pe of ['::before', '::after']) {
      const q = getComputedStyle(el, pe), h = parseFloat(q.height), c = rgb(q.backgroundColor)
      if (q.content === 'none' || q.position !== 'absolute' || !c || !(h > 0 && h <= 2) || parseFloat(q.width) < r.width / 2) continue
      n.aria = { ...(n.aria ?? {}), borders: Math.abs(parseFloat(q.top)) <= 1 ? 'top' : 'bottom' }
      style.stroke = flatText(c, el); style.strokeWidth = h
      break
    }
    if (el.children.length && el instanceof HTMLElement) { // shrink-to-fit: as wide as with width: max-content
      const was = el.style.width
      el.style.width = 'max-content'
      if (Math.abs(el.getBoundingClientRect().width - r.width) < 0.5) n.hug = true
      el.style.width = was
    }
    const pd = el.parentElement ? getComputedStyle(el.parentElement) : null
    if (pd && /flex/.test(pd.display) && !pd.flexDirection.startsWith('column') && parseFloat(s.flexGrow) > 0) n.grow = true
    if (el.matches('li, tr, [role=row], [role=listitem], [role=option]')) {
      const href = el.querySelector('a[href]')?.getAttribute('href')
      const k = el.getAttribute('data-key') ?? el.getAttribute('data-id') ?? (el.id && !/\d{4,}/.test(el.id) ? el.id : null) ?? (href && href !== '#' ? href : null) ?? (el as HTMLElement).innerText?.replace(/\s+/g, ' ').trim().slice(0, 80)
      if (k) n.key = k
    }
    const role = el.getAttribute('role'); if (role) n.role = role
    for (const a of ['aria-selected', 'aria-expanded', 'aria-checked', 'aria-pressed', 'aria-current', 'placeholder', 'aria-label']) { const v = el.getAttribute(a); if (v !== null) (n.aria ??= {})[a.replace('aria-', '')] = v }
    if (el.tagName === 'IMG' || role === 'img' || el.tagName === 'svg' || el.tagName === 'SVG') {
      n.image = { alt: el.getAttribute('alt') ?? el.getAttribute('aria-label') ?? '', kind: el.tagName === 'IMG' ? 'img' : el.tagName.toLowerCase() === 'svg' ? 'svg' : 'role-img' }
      if (n.image.kind === 'svg') { const fillC = el.querySelector('path')?.getAttribute('fill'); n.style.color = flatText(rgb(getComputedStyle(el).color), el); if (fillC && fillC !== 'currentColor' && fillC !== 'none') n.style.color = fillC }
      return n
    }
    const textish = (ownText(el) && inlineOnly(el)) || ((el.tagName === 'INPUT' && !/^(radio|checkbox|range|color|file|hidden|submit|button|reset|image)$/i.test((el as HTMLInputElement).type) || el.tagName === 'TEXTAREA') && ((el as HTMLInputElement).value || el.getAttribute('placeholder'))) // a radio's value is not shown
    if (textish) {
      const val = el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? (el as HTMLInputElement).value || el.getAttribute('placeholder') || '' : (el as HTMLElement).innerText.replace(/\s+/g, ' ').trim()
      const lh = s.lineHeight === 'normal' ? parseFloat(s.fontSize) * 1.2 : parseFloat(s.lineHeight)
      n.style.color = flatText(rgb(el.tagName === 'INPUT' && !(el as HTMLInputElement).value ? getComputedStyle(el, '::placeholder').color : s.color), el)
      n.style.font = { size: parseFloat(s.fontSize), weight: +s.fontWeight, family: s.fontFamily, lineHeight: lh, style: s.fontStyle === 'italic' ? 'italic' : undefined, align: s.textAlign === 'center' ? 'center' as const : s.textAlign === 'right' || s.textAlign === 'end' ? 'end' as const : undefined, letterSpacing: s.letterSpacing === 'normal' ? undefined : parseFloat(s.letterSpacing) || undefined }
      if (s.textDecorationLine !== 'none') n.style.decoration = s.textDecorationLine
      if (el.tagName !== 'INPUT' && el.tagName !== 'TEXTAREA') {
        n.text = val
        const range = document.createRange(); range.selectNodeContents(el)
        const rows = new Map<number, [number, number]>()
        for (const q of Array.from(range.getClientRects())) { const k = Math.round(q.top), v = rows.get(k); rows.set(k, v ? [Math.min(v[0], q.left), Math.max(v[1], q.right)] : [q.left, q.right]) }
        const lines = rows.size
        if (lines > 1) { n.lines = lines; n.lineWidth = Math.ceil(Math.max(...Array.from(rows.values()).map(([a, b]) => b - a))) } // balanced headings break before the box edge
        // 'normal' line height is the font's own (Inter ≈ 1.21): measure it from the laid-out text
        if (s.lineHeight === 'normal' && el.tagName !== 'BUTTON') n.style.font.lineHeight = range.getBoundingClientRect().height / Math.max(1, lines)
      }
      else n.text = val
      // inputs and buttons: the text is a child part inside the box, so the box keeps its paint and padding
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || style.fill || style.stroke || (n.actions.length && (parseFloat(s.paddingLeft) > 0 || parseFloat(s.paddingTop) > 0))) {
        const pl = parseFloat(s.paddingLeft) + parseFloat(s.borderLeftWidth), pt = parseFloat(s.paddingTop) + parseFloat(s.borderTopWidth)
        const label: RawNode = { i: -1, name: el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' ? (el.getAttribute('placeholder') && !(el as HTMLInputElement).value ? 'placeholder' : 'value') : 'label', tag: 'text', text: n.text, lines: n.lines, lineWidth: n.lineWidth, box: [n.box[0] + pl, n.box[1] + pt, n.box[2] - 2 * pl, n.box[3] - 2 * pt], style: { color: n.style.color, font: n.style.font, decoration: n.style.decoration }, actions: [], children: [] }
        delete n.text; delete n.lines; delete n.lineWidth; delete n.style.color; delete n.style.font; delete n.style.decoration
        n.children = [label]
        n.layout = { dir: 'row', gap: 0, pad: [pt, pl, pt, pl], align: 'center', justify: s.textAlign === 'center' || s.justifyContent === 'center' ? 'center' : 'start' }
      }
      return n
    }
    // children (element children, plus loose text runs as text parts)
    const kids: RawNode[] = []
    for (const c of Array.from(el.childNodes)) {
      if (c.nodeType === 1) { const k = node(c as Element, ox, oy); if (k) kids.push(k) }
      else if (c.nodeType === 3 && c.textContent!.trim()) {
        const range = document.createRange(); range.selectNodeContents(c); const q = range.getBoundingClientRect()
        kids.push({ i: -1, name: 'label', tag: 'text', text: c.textContent!.replace(/\s+/g, ' ').trim(), box: edges(q, ox, oy), style: { color: flatText(rgb(s.color), el), font: { size: parseFloat(s.fontSize), weight: +s.fontWeight, family: s.fontFamily, lineHeight: s.lineHeight === 'normal' ? q.height : parseFloat(s.lineHeight) } }, actions: [], children: [] })
      }
    }
    // collapse unpainted wrappers that add nothing: one child, same box, no actions of their own
    const painted = style.fill || style.stroke || style.shadow
    if (!painted && !n.actions.length && !n.role && kids.length === 1 && kids[0].box.every((v, k) => Math.abs(v - n.box[k]) <= 1)) {
      const k = kids[0]; if (/^(box|text|item|section)$/.test(k.name)) k.name = n.name; return k
    }
    // unique names among siblings
    const seen = new Map<string, number>()
    for (const k of kids) { const c = (seen.get(k.name) ?? 0) + 1; seen.set(k.name, c); if (c > 1) k.name = `${k.name}-${c}` }
    for (const k of kids) if (k.i >= 0) document.querySelector(`[data-jb-i~="${k.i}"]`)?.setAttribute('data-jb-name', k.name)
    n.children = kids
    if (kids.length) {
      // layout from geometry (robust to margins, floats and blocks), direction from CSS flex when present
      const bx = n.box, flex = s.display.includes('flex'), fdir = s.flexDirection.startsWith('column') ? 'column' : 'row'
      const sorted = (d: 'row' | 'column') => [...kids].sort((a, b) => (d === 'row' ? a.box[0] - b.box[0] : a.box[1] - b.box[1]))
      const stacked = (d: 'row' | 'column') => sorted(d).every((k, j, a) => j === 0 || (d === 'row' ? k.box[0] >= a[j - 1].box[0] + a[j - 1].box[2] - 1 : k.box[1] >= a[j - 1].box[1] + a[j - 1].box[3] - 1))
      const fixed = (k: RawNode) => { const ks = getComputedStyle(document.querySelector(`[data-jb-i~="${k.i}"]`) ?? el); return k.i >= 0 && (ks.position === 'absolute' || ks.position === 'fixed') }
      const dir: 'row' | 'column' | 'free' = kids.some(fixed) ? 'free' : flex && stacked(fdir) ? fdir : stacked('column') ? 'column' : stacked('row') ? 'row' : 'free'
      if (dir === 'free') n.layout = { dir, gap: 0, pad: [0, 0, 0, 0], align: 'start', justify: 'start' }
      else {
        const a = sorted(dir), gaps = a.slice(1).map((k, j) => (dir === 'row' ? k.box[0] - (a[j].box[0] + a[j].box[2]) : k.box[1] - (a[j].box[1] + a[j].box[3])))
        const gap = gaps.length ? gaps.sort((p, q) => p - q)[Math.floor(gaps.length / 2)] : 0
        const minX = Math.min(...kids.map((k) => k.box[0])), minY = Math.min(...kids.map((k) => k.box[1]))
        const maxX = Math.max(...kids.map((k) => k.box[0] + k.box[2])), maxY = Math.max(...kids.map((k) => k.box[1] + k.box[3]))
        const pad: Pad4 = [minY - bx[1], bx[0] + bx[2] - maxX, bx[1] + bx[3] - maxY, minX - bx[0]].map((v) => Math.max(0, Math.round(v * 100) / 100)) as Pad4
        // cross-axis alignment: the most common of start / center / end across children
        const votes = { start: 0, center: 0, end: 0 }
        for (const k of kids) {
          const [p0, len, c0, clen] = dir === 'row' ? [k.box[1], k.box[3], bx[1] + pad[0], bx[3] - pad[0] - pad[2]] : [k.box[0], k.box[2], bx[0] + pad[3], bx[2] - pad[1] - pad[3]]
          if (Math.abs(len - clen) <= 1) continue
          if (Math.abs(p0 - c0) <= 1) votes.start++; else if (Math.abs(p0 + len / 2 - (c0 + clen / 2)) <= 1.5) votes.center++; else if (Math.abs(p0 + len - (c0 + clen)) <= 1) votes.end++
        }
        const align = (Object.entries(votes).sort((p, q) => q[1] - p[1])[0][1] ? Object.entries(votes).sort((p, q) => q[1] - p[1])[0][0] : 'start') as 'start'
        const justify = s.justifyContent === 'center' ? 'center' : s.justifyContent === 'flex-end' || s.justifyContent === 'end' ? 'end' : 'start'
        n.layout = { dir, gap: Math.max(0, Math.round(gap * 100) / 100), pad, align, justify }
        // uneven gaps (margins, auto margins, space-between): the smallest is the stack gap; the generator adds spacers
        if (gaps.some((g) => Math.abs(g - gap) > 1)) n.layout.gap = Math.max(0, Math.min(...gaps))
        // flexible space (space-between/around, auto margins): widen the row and see which gaps grow with it
        if (dir === 'row' && flex && el instanceof HTMLElement) {
          const els = a.map((k) => (k.i >= 0 ? document.querySelector(`[data-jb-i~="${k.i}"]`) : null))
          const space = (rs: DOMRect[]) => rs.slice(1).map((q, j) => q.left - rs[j].right)
          if (els.every(Boolean)) {
            const before = space(els.map((e) => e!.getBoundingClientRect())), was = [el.style.width, el.style.maxWidth]
            el.style.maxWidth = 'none'; el.style.width = `${r.width + 120}px`
            const after = space(els.map((e) => e!.getBoundingClientRect()))
            el.style.width = was[0]; el.style.maxWidth = was[1]
            a.forEach((k, j) => { if (j && after[j - 1] - before[j - 1] > 10) k.flexBefore = true })
          } else if (/space-(between|around|evenly)/.test(s.justifyContent)) a.forEach((k, j) => { if (j) k.flexBefore = true })
          if (a.some((k) => k.flexBefore)) n.layout.gap = parseFloat(s.columnGap) || 0
        }
      }
    }
    return n
  }

  // components: given, or detected
  const picked: { name: string; selector: string; el: Element }[] = []
  const sel = (el: Element) => { const c = Array.from(el.classList).filter((x) => !hashy(x)); return c.length ? `${el.tagName.toLowerCase()}.${c.map((x) => CSS.escape(x)).join('.')}` : el.id ? `#${CSS.escape(el.id)}` : el.tagName.toLowerCase() }
  if (o.components) for (const [name, selector] of Object.entries(o.components)) { const el = document.querySelector(selector); if (el && visible(el)) picked.push({ name, selector, el }) }
  else {
    const take = (el: Element | null, name?: string) => { if (el && visible(el) && !picked.some((p) => p.el === el || p.el.contains(el))) picked.push({ name: name ?? nameOf(el), selector: sel(el), el }) }
    take(document.querySelector('nav, header, [role=navigation], [role=banner]'), 'nav')
    for (const el of Array.from(document.querySelectorAll('[role=dialog], dialog[open], [role=alertdialog]'))) take(el)
    for (const el of Array.from(document.querySelectorAll('[role=status], [role=alert]'))) take(el)
    // repeated siblings (≥ 3 with the same tag and first class): the first is a component (a list item, a card)
    for (const el of Array.from(document.querySelectorAll('body *'))) {
      const kids = Array.from(el.children).filter(visible)
      if (kids.length < 3) continue
      const key = (k: Element) => `${k.tagName}.${Array.from(k.classList).filter((c) => !hashy(c))[0] ?? ''}`
      const same = kids.filter((k) => key(k) === key(kids[0]))
      if (same.length >= 3 && kids[0].getBoundingClientRect().height > 30) { take(kids[0]); take(el, `${nameOf(kids[0])}-list`) }
    }
    for (const el of Array.from(document.querySelectorAll('main > *, main section, article, aside, form'))) take(el)
  }
  // uniquify component names
  const seen = new Map<string, number>()
  for (const p of picked) { const c = (seen.get(p.name) ?? 0) + 1; seen.set(p.name, c); if (c > 1) p.name = `${p.name}-${c}` }
  const components = picked.slice(0, 16).map((p) => { const r = p.el.getBoundingClientRect(); const tree = node(p.el, r.left, r.top)!; tree.name = p.name; return { name: p.name, selector: p.selector, tree } })
  return { tokens, fonts: [...fonts.entries()].map(([stack, w]) => ({ family: stack.split(',')[0].replace(/["']/g, '').trim(), stack, weights: [...w].sort() })), components }
}

if (process.argv[1] && import.meta.url === pathToFileURL((await import('node:fs')).realpathSync(process.argv[1])).href) { // realpath: an npm bin is a symlink
  const args = process.argv.slice(2)
  const src = args[0]
  if (!src) { console.error('usage: pnpm capture <url | saved-page.html> [--out dir] [--component name=css ...] [--state storage.json] [--no-states]'); process.exit(2) }
  const comps: Record<string, string> = {}
  for (let i = 1; i < args.length; i++) if (args[i] === '--component') { const [k, ...v] = args[++i].split('='); comps[k] = v.join('=') }
  const outFlag = args.indexOf('--out')
  const out = outFlag >= 0 ? args[outFlag + 1] : `out/capture/${(existsSync(src) ? src.split('/').pop()! : new URL(src).hostname).replace(/\.\w+$/, '')}`
  const st = args.indexOf('--state')
  const spec = await capture(src, { components: Object.keys(comps).length ? comps : undefined, outDir: out, states: !args.includes('--no-states'), storageState: st >= 0 ? args[st + 1] : undefined })
  console.log(JSON.stringify({ out, title: spec.title, roles: spec.tokens.roles, fonts: spec.fonts.map((f) => `${f.family} → ${f.substitute}${f.exact ? '' : ' (substitute)'}`), components: spec.components.map((c) => c.name) }, null, 1))
}
