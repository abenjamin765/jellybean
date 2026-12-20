// Prop generator: a captured ProductSpec (src/capture.ts) → an editable JellyBean prop library (TypeScript using
// the author helpers) plus a manifest an agent can query: every prop's parts, text slots, image slots, measured
// states and semantic actions, with the cue that performs each action.
//
// Semantic over pixels: stacks become row/column with measured gaps and padding (spacers where gaps differ),
// widths become 'fill' where a child spans its parent, text stays text (overridable per part), images become
// slots (a placeholder until a bundled image is given), one-sided borders become divider rects.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve } from 'node:path'
import type { CNode, CStyle, ProductSpec } from './capture'

export interface PartInfo { path: string; kind: 'stack' | 'box' | 'text' | 'image' | 'icon'; box: [number, number, number, number]; text?: string; actions?: string[]; states?: string[]; aria?: Record<string, string> }
export interface PropInfo {
  /** screenshot (next to the spec) of what the component sat on: use it as the stage behind the prop */
  backdrop?: string
  /** the whole screen it came from, with the UI hidden: a full-frame background (W×H of the capture viewport) */
  pageBackdrop?: string
  /** an after-state captured by driving the app (component named `base--state`): join the two with a morph */
  variantOf?: { prop: string; state: string }
  /** states that move a "current" marker (aria-current) to another item: state(id, 'current-<item>') */
  current?: string[]
  name: string; factory: string; component: string; size: [number, number]
  parts: PartInfo[]
  text: Record<string, string>
  images: { slot: string; size: [number, number]; round: boolean; alt: string }[]
  states: { part: string; state: string; changes: string[] }[]
  actions: { part: string; verb: string; cue: string }[]
}
export interface Manifest {
  product: string; source: string; generated: string; module: string
  tokens: ProductSpec['tokens']['roles'] & { type: { size: number; weight: number; lineHeight?: number }[]; radii: number[] }
  fonts: ProductSpec['fonts']
  props: PropInfo[]
  usage: string[]
}

const pascal = (s: string) => s.replace(/(^|[-_\s]+)(\w)/g, (_, __, c: string) => c.toUpperCase()).replace(/\W/g, '') || 'Prop'
const q = (s: string) => JSON.stringify(s)
const num = (v: number) => Math.round(v * 100) / 100
/** CSS box-shadow (first layer) → engine shadow. Blur keeps CSS meaning (σ = blur / 2). */
export function shadowOf(css: string | undefined) {
  if (!css) return undefined
  const outer = css.split(/,(?![^(]*\))/).find((part) => !/inset/.test(part)) // inset shadows are rings or glows: not a drop shadow
  const m = outer?.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)(?:,\s*([\d.]+))?\)\s+(-?[\d.]+)px\s+(-?[\d.]+)px\s+([\d.]+)px/)
  if (!m) return undefined
  const h = (v: string) => Math.round(+v).toString(16).padStart(2, '0')
  return { y: +m[6], blur: +m[7], color: `#${h(m[1])}${h(m[2])}${h(m[3])}`, opacity: m[4] === undefined ? 1 : +m[4] }
}
const solid = (c: string | undefined) => (c && c.length === 9 ? c.slice(0, 7) : c)
/** a #rrggbbaa colour composited over an opaque one */
const over = (c: string, under: string) => { if (c.length !== 9) return c.slice(0, 7); const a = parseInt(c.slice(7), 16) / 255; const ch = (k: number) => Math.round(parseInt(c.slice(k, k + 2), 16) * a + parseInt(under.slice(k, k + 2), 16) * (1 - a)).toString(16).padStart(2, '0'); return `#${ch(1)}${ch(3)}${ch(5)}` }
const alphaOf = (c: string | undefined) => (c && c.length === 9 ? parseInt(c.slice(7), 16) / 255 : 1)

/** The engine-side state override for a captured style diff on a node (text colour → fill). */
function override(d: Partial<CStyle>, isText: boolean, base: CStyle) {
  const o: Record<string, unknown> = {}
  if (isText && d.color) o.fill = solid(d.color)
  if (!isText && d.fill) o.fill = d.fill // alpha kept
  if (!isText && d.stroke) o.stroke = solid(d.stroke)
  if (!isText && d.outline) o.stroke = solid(d.outline.split(' ')[1]) // a focus ring, drawn as the stroke
  if (d.opacity !== undefined) o.opacity = d.opacity
  if (isText && d.font && d.font.weight !== base.font?.weight) o.font = { weight: d.font.weight }
  return o
}

interface Ctx { prop: PropInfo; lines: string[]; bg: string; /** where image assets live, relative to the project root */ assets?: string }

function emit(n: CNode, path: string, ctx: Ctx, parent: CNode | undefined, depth: number, bg = ctx.bg): string[] {
  const ind = '  '.repeat(depth + 2)
  const id = path.split('.').pop()!
  const s = n.style
  const part: PartInfo = { path, kind: 'box', box: n.box }
  if (n.actions.length) part.actions = n.actions
  if (n.aria) { const { borders: _b, ...aria } = n.aria; if (Object.keys(aria).length) part.aria = aria }
  ctx.prop.parts.push(part)
  for (const verb of n.actions) {
    const target = `\${id}${path ? '.' + path : ''}`
    const cue = verb === 'type' ? `type('${target}', '…')` : verb === 'open' || verb === 'toggle' || verb === 'select' ? `cursor.click('${target}')` : `cursor.click('${target}')`
    ctx.prop.actions.push({ part: path, verb, cue })
  }
  const contentW = parent?.layout ? parent.box[2] - parent.layout.pad[1] - parent.layout.pad[3] : 0
  const fills = !!parent?.layout && parent.layout.dir === 'column' && Math.abs(n.box[2] - contentW) <= 1 && !n.text && !n.image
  const width = fills || (n.grow && parent?.layout?.dir === 'row') ? `'fill'` : String(n.box[2])
  const common: string[] = []
  if (path) common.push(`id: ${q(id)}`)
  if (n.key) common.push(`key: ${q(n.key)}`) // list items match by key across states (keyed morph)

  // a "current" marker (aria-current) among same-tag siblings: one state per sibling moves the marker there
  const cur = n.children.find((c) => c.aria?.current && c.aria.current !== 'false')
  if (cur) {
    const label = (c: CNode) => c.children.find((k) => k.text !== undefined)
    for (const sib of n.children.filter((c) => c !== cur && c.tag === cur.tag && !c.aria?.current && !!label(c) === !!label(cur))) {
      const d: Record<string, Partial<CStyle>> = { [cur.name]: { fill: sib.style.fill ?? `${bg}00` }, [sib.name]: { fill: cur.style.fill ?? `${bg}00` } }
      const lc = label(cur), ls = label(sib)
      if (lc && ls && lc.style.color !== ls.style.color) { d[`${cur.name}.${lc.name}`] = { color: ls.style.color }; d[`${sib.name}.${ls.name}`] = { color: lc.style.color } }
      ;((n.states ??= {}) as Record<string, Record<string, Partial<CStyle>>>)[`current-${sib.name}`] = d
      ;(ctx.prop.current ??= []).push(`state('\${id}${path ? '.' + path : ''}', 'current-${sib.name}')`)
    }
  }
  // states (measured) → overrides on this node, keyed by relative part path
  if (n.states) {
    const byState: string[] = []
    for (const [state, diffs] of Object.entries(n.states)) {
      const entries: string[] = []
      for (const [rel, d] of Object.entries(diffs!)) {
        const target = rel ? findPath(n, rel) : n
        const o = override(d, !!target?.text, target?.style ?? {})
        if (Object.keys(o).length) { entries.push(`${q(rel)}: ${JSON.stringify(o)}`); ctx.prop.states.push({ part: [path, rel].filter(Boolean).join('.'), state, changes: Object.keys(o) }) }
      }
      if (entries.length) byState.push(`${q(state)}: { ${entries.join(', ')} }`)
    }
    if (byState.length) { common.push(`states: { ${byState.join(', ')} }`); part.states = Object.keys(n.states) }
  }

  if (n.image) {
    const round = (s.radius ?? 0) >= Math.min(n.box[2], n.box[3]) / 2 - 1
    if (n.image.kind === 'svg') {
      part.kind = 'icon'
      // icons are not copied: a soft placeholder of the icon's size and colour
      if (n.image.asset && ctx.assets) return [`${ind}image({ ${[...common, `src: ${q(`${ctx.assets}/${n.image.asset}`)}`, `width: ${n.box[2]}`, `height: ${n.box[3]}`, `fit: 'contain'`].join(', ')} })`]
    return [`${ind}rect({ ${[...common, `width: ${n.box[2]}`, `height: ${n.box[3]}`, `radius: ${num(Math.min(n.box[2], n.box[3]) / 4)}`, `fill: ${q(solid(s.color) ?? '#999999')}`, 'opacity: 0.35'].join(', ')} })`]
    }
    part.kind = 'image'
    ctx.prop.images.push({ slot: path, size: [n.box[2], n.box[3]], round, alt: n.image.alt })
    const r = round ? n.box[2] / 2 : s.radius ?? 0
    return [`${ind}img(${q(path)}, { ${[...common, `width: ${n.box[2]}`, `height: ${n.box[3]}`, r ? `radius: ${num(r)}` : '', `fill: ${q(solid(s.fill) ?? '#d9d6cf')}`].filter(Boolean).join(', ')} })`]
  }
  if (n.text !== undefined && !n.children.length) {
    part.kind = 'text'; part.text = n.text
    ctx.prop.text[path] = n.text
    const f = s.font!
    const font = [`size: ${num(f.size)}`, `weight: ${f.weight}`, f.lineHeight ? `lineHeight: ${num(f.lineHeight / f.size)}` : '', f.style ? `style: 'italic'` : '', f.letterSpacing ? `letterSpacing: ${num(f.letterSpacing)}` : ''].filter(Boolean).join(', ')
    const wrap = (n.lines ?? 1) > 1 ? [`maxWidth: ${(f.align ? n.box[2] : Math.min(n.box[2], n.lineWidth ?? n.box[2])) + 1}`, ...(f.align ? [`textAlign: '${f.align}'`] : [])] : []
    const op = alphaOf(s.color) < 1 ? [`opacity: ${num(alphaOf(s.color))}`] : []
    return [`${ind}text({ ${[...common, `text: t(${q(path)}, ${q(n.text)})`, `font: { ${font} }`, `fill: ${q(solid(s.color) ?? '#000000')}`, ...wrap, ...op].join(', ')} })`]
  }

  // a container: stack (row/column) or free placement
  part.kind = n.children.length ? 'stack' : 'box'
  const paint: string[] = []
  const borders = n.aria?.borders
  // a fill that only appears in a state (hover backgrounds) starts as the backdrop, so it can animate (hex → hex)
  const stateFill = n.states && Object.values(n.states).some((d) => d?.['']?.fill) // a focus ring is the stroke's job
  if (s.fill) paint.push(`fill: ${q(s.fill)}`) // #rrggbbaa keeps glass translucent without fading the children
  // at rest it is the backdrop: fully transparent when the state paint is itself translucent (glass hovers)
  else if (stateFill) paint.push(`fill: ${q(Object.values(n.states!).some((d) => (d?.['']?.fill?.length ?? 0) === 9) ? `${bg}00` : bg)}`)
  if (!s.stroke && n.states && Object.values(n.states).some((d) => d?.['']?.outline || d?.['']?.stroke)) paint.push(`stroke: ${q(`${bg}00`)}`, 'strokeWidth: 2') // invisible until focused
  if (s.stroke && !borders) paint.push(`stroke: ${q(solid(s.stroke)!)}`, `strokeWidth: ${s.strokeWidth ?? 1}`)
  if (s.radius) paint.push(`radius: ${num(s.radius)}`)
  const sh = shadowOf(s.shadow); if (sh) paint.push(`shadow: ${JSON.stringify(sh)}`)
  if (s.opacity !== undefined) paint.push(`opacity: ${s.opacity}`)
  const kind = paint.length || n.states ? `kind: 'rect', ` : ''
  const L = n.layout
  const kids: string[] = []
  const childLines = (c: CNode) => emit(c, path ? `${path}.${c.name}` : c.name, ctx, n, depth + 1, s.fill ? over(s.fill, bg) : bg)
  const divider = (c: CNode, side: string) => c.aria?.borders?.includes(side) && c.style.stroke ? [`${ind}  rect({ width: ${L?.dir === 'column' ? `'fill'` : c.box[2]}, height: ${c.style.strokeWidth ?? 1}, fill: ${q(solid(c.style.stroke)!)} })`] : []
  if (!L || L.dir === 'free') {
    for (const c of n.children) {
      const lines = childLines(c)
      lines[0] = lines[0].replace(/\(\{ /, `({ x: ${c.box[0] - n.box[0]}, y: ${c.box[1] - n.box[1]}, `)
      kids.push(lines.join('\n'))
    }
    const head = `${ind}group({ ${[...common, `width: ${width}`, `height: ${n.box[3]}`, ...paint].join(', ')} }`
    return kids.length ? [`${head},`, kids.join(',\n'), `${ind})`] : [`${head})`]
  }
  // a one-sided border is emitted as a divider beside this node, so it takes no space inside it
  const bw = borders ? n.style.strokeWidth ?? 1 : 0
  if (borders?.includes('bottom')) L.pad[2] = Math.max(0, L.pad[2] - bw)
  if (borders?.includes('top')) L.pad[0] = Math.max(0, L.pad[0] - bw)
  const boxH = n.box[3] - (borders?.includes('bottom') ? bw : 0) - (borders?.includes('top') ? bw : 0)
  // a row that hugs its content keeps its padding; in a fixed-width row, leftover space at the end is slack, not padding
  const kidsW = n.children.length ? Math.max(...n.children.map((c) => c.box[0] + c.box[2])) - Math.min(...n.children.map((c) => c.box[0])) : 0
  const rowHugs = L.dir === 'row' && width !== `'fill'` && n.children.length > 0 && !n.children.some((c) => c.grow || c.flexBefore) && (n.hug || Math.abs(L.pad[1] + L.pad[3] + kidsW - n.box[2]) <= 1)
  // a shrink-to-fit stack (measured in the browser) leaves its width to the content: our text metrics differ from the browser's by a pixel or so
  const hugs = rowHugs || (!!n.hug && width !== `'fill'` && n.children.length > 0)
  if (L.dir === 'row' && !rowHugs) L.pad[1] = Math.min(L.pad[1], L.pad[3])
  const sorted = [...n.children].sort((a, b) => (L.dir === 'row' ? a.box[0] - b.box[0] : a.box[1] - b.box[1]))
  const end = (c: CNode) => (L.dir === 'row' ? c.box[0] + c.box[2] : c.box[1] + c.box[3])
  const start = (c: CNode) => (L.dir === 'row' ? c.box[0] : c.box[1])
  const contentEnd = L.dir === 'row' ? n.box[0] + n.box[2] - L.pad[1] : n.box[1] + n.box[3] - L.pad[2]
  // uneven gaps: no stack gap, every gap is an exact spacer (CSS margins have no single-gap equivalent)
  const gaps = sorted.slice(1).map((c, j) => start(c) - end(sorted[j]))
  // flexible space measured in the browser (space-between, auto margins): the stack gap is the CSS gap, and each
  // flexible gap is a 'fill' spacer on top of it, so the row lays out like the CSS at any width and in every state
  const flexible = L.dir === 'row' && n.children.some((c) => c.flexBefore)
  const uneven = !flexible && gaps.some((g) => Math.abs(g - L.gap) > 1)
  const gap = uneven ? 0 : L.gap
  sorted.forEach((c, j) => {
    if (j > 0 && flexible) { if (c.flexBefore) kids.push(`${ind}  group({ width: 'fill', height: 1 })`) }
    else if (j > 0) {
      const extra = uneven ? start(c) - end(sorted[j - 1]) : 0
      const lastFlush = Math.abs(end(sorted[sorted.length - 1]) - contentEnd) <= 1 && L.pad[L.dir === 'row' ? 1 : 2] <= L.pad[L.dir === 'row' ? 3 : 0] + 1
      // a big gap before content flush with the far edge is an auto margin: a flexible spacer
      if (extra > 1) kids.push(`${ind}  group({ ${L.dir === 'row' ? (lastFlush && extra > 24 ? `width: 'fill'` : `width: ${extra}`) + ', height: 1' : `width: 1, height: ${extra}`} })`)
    }
    const top = divider(c, 'top'), bottom = divider(c, 'bottom')
    if (L.dir === 'row' && (top.length || bottom.length)) // in a row, a top/bottom hairline stacks with its cell, not beside it
      kids.push(`${ind}  column({ width: ${c.grow ? `'fill'` : c.box[2]} },\n${[...top, childLines(c).join('\n'), ...bottom].join(',\n')}\n${ind}  )`)
    else kids.push(...top, childLines(c).join('\n'), ...bottom)
  })
  // heights: given when the content would not produce it (fixed-height bars, cards with slack)
  const content = L.dir === 'column'
    ? L.pad[0] + L.pad[2] + (sorted.length ? end(sorted[sorted.length - 1]) - start(sorted[0]) : 0)
    : L.pad[0] + L.pad[2] + Math.max(0, ...n.children.map((c) => c.box[3]))
  // sizes are given only where the content would not produce them: a stack that hugs its content (nav links, buttons,
  // cards) stays auto, so longer override text grows it and hidden rows shrink it
  const fixedH = Math.abs(content - boxH) > 1 || (n.actions.length > 0 && kind !== '') // painted controls (buttons) keep their measured height
  // a fixed-height row centres its children: top/bottom padding (read off the browser's text boxes, which are not ours)
  // would only push our slightly taller text out of the box
  if (fixedH && L.dir === 'row' && L.align === 'center') L.pad[0] = L.pad[2] = 0
  const pad = L.pad.every((v) => v === L.pad[0]) ? String(L.pad[0]) : `[${L.pad.join(', ')}]`
  const opts = [...common, hugs ? '' : `width: ${width}`, fixedH ? `height: ${boxH}` : '', gap ? `gap: ${gap}` : '', pad !== '0' ? `pad: ${pad}` : '', L.align !== 'start' ? `align: '${L.align}'` : '', L.justify !== 'start' ? `justify: '${L.justify}'` : '', ...paint].filter(Boolean)
  const head = `${ind}${L.dir}({ ${kind}${opts.join(', ')} }`
  if (!kids.length) return [`${head})`]
  return [`${head},`, kids.join(',\n'), `${ind})`] // one expression per child, multi-line ones included
}

function findPath(n: CNode, rel: string): CNode | undefined {
  let cur: CNode | undefined = n
  for (const seg of rel.split('.')) cur = cur?.children.find((c) => c.name === seg)
  return cur
}

/** Generate the library. `fiction` swaps text (exact strings, e.g. real names → fictional ones) before emitting. */
export function generate(spec: ProductSpec, o: { product: string; moduleFile: string; fiction?: Record<string, string>; only?: string[]; /** directory holding the spec's assets/, relative to the project root */ assets?: string }): { code: string; manifest: Manifest } {
  const swap = (s: string) => { let out = s; for (const [k, v] of Object.entries(o.fiction ?? {})) out = out.split(k).join(v); return out }
  const props: PropInfo[] = []
  const blocks: string[] = []
  const comps = spec.components.filter((c) => !o.only || o.only.includes(c.name))
  for (const c of comps) {
    const tree = mapText(c.tree, swap)
    const factory = pascal(c.name)
    const prop: PropInfo = { name: c.name, factory, component: c.selector, size: [tree.box[2], tree.box[3]], ...(c.backdrop ? { backdrop: c.backdrop } : {}), ...(c.pageBackdrop ? { pageBackdrop: c.pageBackdrop } : {}), ...(c.name.includes('--') ? { variantOf: { prop: c.name.split('--')[0], state: c.name.split('--')[1] } } : {}), parts: [], text: {}, images: [], states: [], actions: [] }
    const ctx: Ctx = { prop, lines: [], bg: spec.tokens.roles.page ?? '#ffffff', assets: o.assets }
    const body = emit(tree, '', ctx, undefined, 0)
    body[0] = body[0].replace(/\(\{ /, '({ id, ')
    const textKeys = Object.keys(prop.text)
    const imgKeys = prop.images.map((i) => i.slot)
    blocks.push([
      `/** ${c.name} (captured from ${c.selector}), ${prop.size[0]}×${prop.size[1]}. Parts: ${prop.parts.filter((p) => p.path).length}; actions: ${prop.actions.map((a) => `${a.verb} ${a.part || '(self)'}`).join(', ') || 'none'}. */`,
      `export function ${factory}(o: { id?: string; text?: Partial<Record<${textKeys.map(q).join(' | ') || 'string'}, string>>; images?: Partial<Record<${imgKeys.map(q).join(' | ') || 'string'}, string>> } & Omit<Partial<Node>, 'type' | 'children' | 'text'> = {}): Node {`,
      `  const { id = ${q(c.name)}, text: tx, images, ...rest } = o`,
      `  const t = (k: string, d: string) => (tx as Record<string, string> | undefined)?.[k] ?? d`,
      `  const img = (k: string, b: { id?: string; width: number; height: number; radius?: number; fill: string }) => (images as Record<string, string> | undefined)?.[k] ? image({ ...b, src: (images as Record<string, string>)[k] }) : rect(b)`,
      `  return { ...(`,
      ...body,
      `  ), ...rest }`,
      `}`,
    ].join('\n'))
    props.push(prop)
  }
  const importFrom = relative(dirname(resolve(o.moduleFile)), resolve('src')).split('\\').join('/')
  const code = [
    `// ${o.product} prop library, generated by src/generate.ts from ${spec.source} (${spec.captured.slice(0, 10)}).`,
    `// Edit freely: these are ordinary JellyBean props. Regenerating overwrites this file.`,
    `import { column, group, image, rect, row, text } from '${importFrom.startsWith('.') ? importFrom : './' + importFrom}/author'`,
    `import type { Node } from '${importFrom.startsWith('.') ? importFrom : './' + importFrom}/model'`,
    `void group; void column; void row`,
    '',
    `export const TOKENS = ${JSON.stringify(spec.tokens.roles)} as const`,
    '',
    ...blocks.map((b) => b + '\n'),
  ].join('\n')
  const manifest: Manifest = {
    product: o.product, source: spec.source, generated: new Date().toISOString(), module: o.moduleFile,
    tokens: { ...spec.tokens.roles, type: spec.tokens.type.map(({ size, weight, lineHeight }) => ({ size, weight, lineHeight })), radii: spec.tokens.radii.map((r) => r.value) },
    fonts: spec.fonts,
    props,
    usage: [
      `import { ${props.map((p) => p.factory).join(', ')} } from '${o.moduleFile}'`,
      `Place a prop: Factory({ id: 'x', text: { 'path.to.part': 'New text' }, images: { slot: 'assets/a.png' } }); its parts are addressed as x.path.to.part.`,
      `Actions: each entry's cue (with \${id} replaced by the prop's id) performs it. States: state('x.part', name) (hover, focus, pressed, selected).`,
    ],
  }
  return { code, manifest }
}

const mapText = (n: CNode, f: (s: string) => string): CNode => ({ ...n, text: n.text === undefined ? undefined : f(n.text), children: n.children.map((c) => mapText(c, f)) })

/** Write props.ts and manifest.json for a captured spec. */
export function writeLibrary(spec: ProductSpec, dir: string, o: { product: string; fiction?: Record<string, string>; only?: string[]; /** the spec's directory: its assets/ are copied into the library */ from?: string }) {
  mkdirSync(dir, { recursive: true })
  const moduleFile = `${dir}/props.ts`
  if (o.from && existsSync(`${o.from}/assets`)) cpSync(`${o.from}/assets`, `${dir}/assets`, { recursive: true })
  const { code, manifest } = generate(spec, { ...o, moduleFile, assets: o.from && existsSync(`${dir}/assets`) ? relative('.', dir).split('\\').join('/') : undefined })
  writeFileSync(moduleFile, code)
  writeFileSync(`${dir}/manifest.json`, JSON.stringify(manifest, null, 1))
  return { moduleFile, manifest }
}

if (process.argv[1] && import.meta.url === (await import('node:url')).pathToFileURL((await import('node:fs')).realpathSync(process.argv[1])).href) { // realpath: an npm bin is a symlink
  const { readFileSync } = await import('node:fs')
  const args = process.argv.slice(2), flag = (k: string) => { const i = args.indexOf(`--${k}`); return i < 0 ? undefined : args[i + 1] }
  if (!args[0]) { console.error('usage: pnpm generate <spec.json> --product Name [--out dir] [--fiction map.json] [--only a,b]'); process.exit(2) }
  const spec = JSON.parse(readFileSync(args[0], 'utf8')) as ProductSpec
  const fiction = flag('fiction') ? JSON.parse(readFileSync(flag('fiction')!, 'utf8')) : undefined
  const out = flag('out') ?? `${dirname(args[0])}/lib`
  const { moduleFile, manifest } = writeLibrary(spec, out, { product: flag('product') ?? spec.title, fiction, only: flag('only')?.split(','), from: dirname(args[0]) })
  console.log(JSON.stringify({ module: moduleFile, manifest: `${out}/manifest.json`, props: manifest.props.map((p) => ({ factory: p.factory, size: p.size, actions: p.actions.length, states: p.states.length, images: p.images.length })) }, null, 1))
}
